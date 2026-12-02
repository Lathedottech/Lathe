import { expect, test, type Page } from '@playwright/test';

/**
 * Project workspace (P9-04): create a project, submit a specification, approve it,
 * start a run, review and approve the plan, edit the specification afterwards.
 * Users are those of the Engine fixture (`fake-engine.mjs`): an operator who submits,
 * an approver who decides, an owner who can do both, and a viewer (Ada in Globex).
 * The fixture proposes a fixed plan when a run starts, standing in for the planner agent.
 */
const PASSWORD = process.env['LATHE_E2E_PASSWORD'] ?? '';
const SEED_PROJECT = '0d000000-0000-4000-8000-000000000001';

const main = (page: Page) => page.locator('#main');

/** Waits for hydration, so a click is never a native form submit. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
}

async function signInAs(page: Page, email: string, org = 'Acme') {
  await page.context().clearCookies();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Organization').selectOption({ label: org });
  await expect(page.getByTestId('active-role')).toBeVisible();
}

/** Creates a uniquely named project through the form and opens it. Returns its name. */
async function createProject(page: Page): Promise<string> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const name = `Knowledge base ${stamp}`;
  await open(page, '/projects');
  await page.getByLabel('Project name').fill(name);
  await page.getByLabel('Slug').fill(`kb-${stamp}`);
  await page.getByLabel('Target app').fill('support-desk');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(main(page).getByRole('link', { name })).toBeVisible();
  await main(page).getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await page.waitForLoadState('networkidle');
  return name;
}

async function submitSpec(page: Page, title: string) {
  await page.getByLabel('Title').fill(title);
  await page
    .getByLabel('Specification (Markdown)')
    .fill(`# ${title}\n\nArticles are scoped to the org.`);
  await page.getByRole('button', { name: 'Submit specification' }).click();
  await expect(main(page).getByRole('link', { name: title })).toBeVisible();
}

test('specification to approved plan, then an edit asks for approval again', async ({ page }) => {
  // The operator creates the project and submits a specification. The role cannot decide it.
  await signInAs(page, 'operator@lathe.test');
  await createProject(page);
  const projectUrl = page.url();
  await submitSpec(page, 'Articles');

  await main(page).getByRole('link', { name: 'Articles' }).click();
  await page.waitForLoadState('networkidle');
  const specUrl = page.url();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Reject' })).toBeDisabled();
  await expect(page.getByText('cannot approve a specification')).toBeVisible();

  // Without an approved specification there is nothing to run.
  await open(page, projectUrl);
  await expect(page.getByText('No approved specification yet')).toBeVisible();

  // The approver approves exactly the content they see.
  await signInAs(page, 'approver@lathe.test');
  await open(page, specUrl);
  const shown = (await page.getByTestId('decision-hash').textContent()) ?? '';
  expect(shown).toMatch(/^[a-f0-9]{64}$/);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Approval recorded.' })).toBeVisible();
  await page.reload();
  await expect(main(page).getByText('approved', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByText('This specification is approved')).toBeVisible();

  // The operator starts a demo run with the labeled fault, and reviews the plan.
  await signInAs(page, 'operator@lathe.test');
  await open(page, projectUrl);
  await page.getByLabel('Demo run').check();
  await page.getByLabel(/drop-tenant-filter/).check();
  await page.getByRole('button', { name: 'Start run' }).click();
  const row = main(page).getByRole('row').filter({ hasText: 'Planned' });
  await expect(row).toContainText('injected by Lathe');
  await expect(row).toContainText('0 of 3');
  await row.getByRole('link', { name: 'Review plan' }).click();
  await page.waitForLoadState('networkidle');
  const planUrl = page.url();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Task plan');
  await expect(main(page).getByText('Add the article model and its tenant table')).toBeVisible();
  await expect(main(page).getByText('apps/support-desk/src/kb/routes.ts')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByText('cannot approve a plan')).toBeVisible();

  // The approver approves the plan. The decision then closes.
  await signInAs(page, 'approver@lathe.test');
  await open(page, planUrl);
  await expect(page.getByRole('button', { name: 'Approve' })).toBeEnabled();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Approval recorded.' })).toBeVisible();
  await page.reload();
  await expect(main(page).getByText('approved', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByText('This plan is approved')).toBeVisible();
  await expect(page.getByText('needs approving again')).toHaveCount(0);

  // Editing the specification supersedes it: the plan now needs approving again.
  await signInAs(page, 'operator@lathe.test');
  await open(page, specUrl);
  await expect(page.getByText('submits version 2')).toBeVisible();
  await page.getByLabel('Specification (Markdown)').fill('# Articles\n\nNow with tags.');
  await page.getByRole('button', { name: 'Submit new version' }).click();
  await expect(page).toHaveURL(projectUrl);
  const table = main(page).getByRole('table', { name: 'Specifications of this project' });
  await expect(table.getByRole('row').filter({ hasText: 'v2' })).toContainText('submitted');
  await expect(table.getByRole('row').filter({ hasText: 'v1' })).toContainText('superseded');

  await open(page, planUrl);
  await expect(page.getByText('needs approving again')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
});

test("the Engine refuses the submitter's own approval, and the UI shows its answer", async ({
  page,
}) => {
  // An owner holds both permissions, so the buttons are enabled. Separation of duties
  // is the Engine's rule, and the page shows the refusal instead of hiding it.
  await signInAs(page, 'ada@lathe.test');
  await createProject(page);
  await submitSpec(page, 'Own spec');
  await main(page).getByRole('link', { name: 'Own spec' }).click();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button', { name: 'Approve' })).toBeEnabled();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(main(page).getByRole('alert')).toContainText('not allowed');
  await expect(page.getByRole('status').filter({ hasText: 'recorded' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('decision-hash')).toBeVisible();
});

test('a plan opened under another project is not found', async ({ page }) => {
  await signInAs(page, 'operator@lathe.test');
  await createProject(page);
  await submitSpec(page, 'For another project');
  await main(page).getByRole('link', { name: 'For another project' }).click();
  await page.waitForLoadState('networkidle');
  // The spec of this project, asked for under the seeded project, is reported as missing.
  const specPath = new URL(page.url()).pathname;
  const specId = specPath.split('/').at(-1) ?? '';
  await open(page, `/projects/${SEED_PROJECT}/specs/${specId}`);
  await expect(main(page).getByRole('alert')).toContainText('Not found');
  await expect(page.getByText('For another project')).toHaveCount(0);
});

test('a viewer sees no forms, and the Engine refuses the request anyway', async ({ page }) => {
  await signInAs(page, 'ada@lathe.test', 'Globex');
  await expect(page.getByTestId('active-role')).toHaveText('viewer');
  await open(page, '/projects');
  await expect(main(page).getByRole('link', { name: 'Team Ops Tasks' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create project' })).toHaveCount(0);

  await main(page).getByRole('link', { name: 'Team Ops Tasks' }).click();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Specifications', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit specification' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start run' })).toHaveCount(0);

  const projectId = new URL(page.url()).pathname.split('/').at(-1) ?? '';
  const direct = await page.request.post(`/v1/projects/${projectId}/specs`, {
    data: { title: 'x', body: 'y' },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(direct.status()).toBe(403);
});
