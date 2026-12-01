import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/projects',
}));

const { DecisionPanel } = await import('./decision-panel');
const { CreateRunForm } = await import('./create-run-form');
const { SubmitSpecForm } = await import('./submit-spec-form');
const { CreateProjectForm } = await import('./create-project-form');

const HASH = 'ab'.repeat(32);
const PLAN = '11111111-1111-4111-8111-111111111111';
const SPEC = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const REQUEST = '44444444-4444-4444-8444-444444444444';

/** Test fixture: records same-origin POSTs and answers with a chosen status and body. */
let posts: { url: string; body: Record<string, unknown> }[] = [];
let reply: { status: number; body: unknown } = { status: 201, body: {} };

beforeEach(() => {
  posts = [];
  reply = { status: 201, body: {} };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    posts.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** The form a button belongs to. Throws, so a missing form fails the test instead of passing silently. */
function formOf(button: HTMLElement): HTMLFormElement {
  const form = button.closest('form');
  if (form === null) throw new Error('button is not inside a form');
  return form;
}

const apiError = (code: string, message: string) => ({ code, message, requestId: REQUEST });
const enabled = { enabled: true, reason: null } as const;

describe('DecisionPanel', () => {
  it('shows the full content hash the decision applies to', () => {
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    expect(screen.getByTestId('decision-hash').textContent).toBe(HASH);
  });

  it('approves a plan with exactly the decision and the shown hash', async () => {
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: `/v1/plans/${PLAN}/decision`,
      body: { decision: 'approved', contentSha256: HASH },
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status').textContent).toBe('Approval recorded.');
  });

  it('rejects a specification through the specification route', async () => {
    render(
      <DecisionPanel kind="spec" subjectId={SPEC} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: `/v1/specs/${SPEC}/decision`,
      body: { decision: 'rejected', contentSha256: HASH },
    });
  });

  it('never sends an org id, a role or a verdict', async () => {
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(Object.keys(posts[0]?.body ?? {}).sort()).toEqual(['contentSha256', 'decision']);
  });

  it('disables both buttons with the reason, and sends nothing, when not allowed', () => {
    const reason = 'Your role in this organization cannot approve a plan.';
    render(
      <DecisionPanel
        kind="plan"
        subjectId={PLAN}
        contentSha256={HASH}
        availability={{ enabled: false, reason }}
      />,
    );
    const approve = screen.getByRole('button', { name: 'Approve' });
    const reject = screen.getByRole('button', { name: 'Reject' });
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    expect((reject as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(approve);
    fireEvent.click(reject);
    expect(posts).toHaveLength(0);
    expect(screen.getByText(reason)).toBeTruthy();
  });

  it('says that nothing was recorded when the content changed', async () => {
    reply = {
      status: 409,
      body: apiError('stale_approval', 'the content changed after it was shown'),
    };
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/nothing was recorded/);
    expect(router.refresh).not.toHaveBeenCalled();
    // The user can try again after reloading: the buttons stay available.
    expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("shows the Engine's refusal as is, for example separation of duties", async () => {
    reply = { status: 403, body: apiError('forbidden', 'not allowed') };
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('not allowed');
    expect(alert.textContent).toContain(REQUEST);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('disables the buttons once a decision is recorded', async () => {
    render(
      <DecisionPanel kind="plan" subjectId={PLAN} contentSha256={HASH} availability={enabled} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await screen.findByRole('status');
    expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Reject' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe('CreateRunForm', () => {
  const specs = [{ id: SPEC, title: 'Knowledge base', version: 2 }];
  const submit = () => fireEvent.submit(formOf(screen.getByRole('button', { name: 'Start run' })));

  it('offers no form without an approved specification', () => {
    render(<CreateRunForm projectId={PROJECT} specs={[]} />);
    expect(screen.queryByRole('button', { name: 'Start run' })).toBeNull();
    expect(screen.getByText(/No approved specification yet/)).toBeTruthy();
  });

  it('starts a standard run with no fault', async () => {
    render(<CreateRunForm projectId={PROJECT} specs={specs} />);
    submit();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: `/v1/projects/${PROJECT}/runs`,
      body: { specId: SPEC, demo: false, faultInjection: null },
    });
  });

  it('allows the demo fault only on a demo run, and labels it', async () => {
    render(<CreateRunForm projectId={PROJECT} specs={specs} />);
    const fault = screen.getByLabelText(/drop-tenant-filter/) as HTMLInputElement;
    expect(fault.disabled).toBe(true);
    expect(screen.getByText(/injected by Lathe/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Demo run'));
    expect(fault.disabled).toBe(false);
    fireEvent.click(fault);
    submit();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body).toEqual({
      specId: SPEC,
      demo: true,
      faultInjection: 'drop-tenant-filter',
    });
  });

  it('drops the fault when the demo flag is turned off again', async () => {
    render(<CreateRunForm projectId={PROJECT} specs={specs} />);
    fireEvent.click(screen.getByLabelText('Demo run'));
    fireEvent.click(screen.getByLabelText(/drop-tenant-filter/));
    fireEvent.click(screen.getByLabelText('Demo run'));
    submit();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body).toEqual({ specId: SPEC, demo: false, faultInjection: null });
  });

  it("shows the Engine's refusal", async () => {
    reply = { status: 409, body: apiError('conflict', 'the spec is not approved') };
    render(<CreateRunForm projectId={PROJECT} specs={specs} />);
    submit();
    expect((await screen.findByRole('alert')).textContent).toContain('the spec is not approved');
  });
});

describe('SubmitSpecForm', () => {
  const fill = (title: string, body: string) => {
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: title } });
    fireEvent.change(screen.getByLabelText(/Specification \(Markdown\)/), {
      target: { value: body },
    });
    fireEvent.submit(formOf(screen.getByRole('button', { name: /Submit/ })));
  };

  it('submits a new specification without supersedes', async () => {
    render(<SubmitSpecForm projectId={PROJECT} />);
    fill('Knowledge base', '# Articles');
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: `/v1/projects/${PROJECT}/specs`,
      body: { title: 'Knowledge base', body: '# Articles' },
    });
  });

  it('submits an edit as a new version that supersedes the old one', async () => {
    render(
      <SubmitSpecForm
        projectId={PROJECT}
        supersedes={{ id: SPEC, version: 1, title: 'Knowledge base', body: '# Articles' }}
      />,
    );
    expect(screen.getByText(/submits version 2/)).toBeTruthy();
    fill('Knowledge base', '# Articles and tags');
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body).toEqual({
      title: 'Knowledge base',
      body: '# Articles and tags',
      supersedes: SPEC,
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/projects/${PROJECT}`));
  });
});

describe('CreateProjectForm', () => {
  it('sends the name, slug and target app, and nothing about an org', async () => {
    render(<CreateProjectForm />);
    fireEvent.change(screen.getByLabelText('Project name'), {
      target: { value: 'Support Desk KB' },
    });
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'support-desk-kb' } });
    fireEvent.change(screen.getByLabelText('Target app'), { target: { value: 'support-desk' } });
    fireEvent.submit(formOf(screen.getByRole('button', { name: 'Create project' })));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: '/v1/projects',
      body: { name: 'Support Desk KB', slug: 'support-desk-kb', targetApp: 'support-desk' },
    });
  });

  it("shows the Engine's refusal", async () => {
    reply = { status: 403, body: apiError('forbidden', 'not allowed') };
    render(<CreateProjectForm />);
    fireEvent.submit(formOf(screen.getByRole('button', { name: 'Create project' })));
    expect((await screen.findByRole('alert')).textContent).toContain('not allowed');
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
