import { expect, test, type Page } from '@playwright/test';
import { main, open, openFirstRun, projectWithRun, signInAs } from './helpers';

/**
 * Verification and delivery screens (P9-06). The data comes from the Engine FIXTURE
 * (`fake-engine.mjs`): reports, evidence, patches and a delivery derived from the scripted run,
 * with real sha256 hashes so the page's own checks can pass or fail. This is not an Engine run.
 * A spec titled `[fixture:tampered]` makes the fixture send data altered after hashing.
 */

/** Runs a project's first run to the end and returns its id. */
async function runToEnd(
  page: Page,
  options: { title: string; fault: boolean; outcome: string },
): Promise<string> {
  await projectWithRun(page, { title: options.title, fault: options.fault });
  await openFirstRun(page);
  await expect(page.getByTestId('run-outcome')).toContainText(options.outcome, {
    timeout: 30_000,
  });
  return new URL(page.url()).pathname.split('/').at(-1) ?? '';
}

const hashChecks = (page: Page) => page.getByTestId('hash-check');
const noMergeOrDeploy = async (page: Page) => {
  await expect(page.getByRole('button', { name: /merge|deploy/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /merge|deploy/i })).toHaveCount(0);
};

test('a repaired demo run shows the catch, the repair and hashes that match', async ({ page }) => {
  await runToEnd(page, { title: 'Articles', fault: true, outcome: 'Verified' });
  await page.getByRole('link', { name: 'Verification and evidence' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Verification of run');

  // Key results come from the latest report, which passed after the repair.
  const key = page.getByTestId('key-results');
  await expect(key.locator('[data-gate="tenant-isolation"]')).toHaveAttribute(
    'data-status',
    'passed',
  );
  await expect(key.locator('[data-gate="rbac"]')).toHaveAttribute('data-status', 'passed');
  await expect(key.locator('[data-gate="security"]')).toHaveAttribute('data-status', 'passed');

  // The first verification caught the injected bug, with the real finding and the label.
  const first = main(page).locator('section', { hasText: 'First verification' }).first();
  await expect(first).toContainText('Org B could read 3 tickets that belong to Org A');
  await expect(first).toContainText('apps/support-desk/src/tickets/list.ts:42');
  await expect(first.getByTestId('report-fault')).toContainText('injected by Lathe');
  await expect(main(page).getByText('Verification after repair 1').first()).toBeVisible();
  await expect(page.getByTestId('report-fault')).toHaveCount(1);

  // Two reports and two patches, every recomputed hash matches.
  await expect(hashChecks(page)).toHaveCount(4);
  for (const check of await hashChecks(page).all())
    await expect(check).toHaveAttribute('data-ok', 'true');

  // The label is on the failing gate of the first report and on the injected build patch.
  await expect(page.getByTestId('injected-label')).toHaveCount(2);
  await expect(first.getByTestId('injected-label')).toHaveCount(1);
  await expect(page.getByTestId('key-results').getByTestId('injected-label')).toHaveCount(0);

  // The evidence chain links up.
  await expect(page.getByTestId('chain-status')).toContainText('Chain linked');
  await expect(main(page).getByRole('cell', { name: 'Fault injection' })).toHaveCount(1);

  // Both patches are shown as text, and the injected line is visible in the build patch.
  await expect(main(page).getByText('Build patch', { exact: true })).toBeVisible();
  await expect(main(page).getByText('Repair patch 1', { exact: true })).toBeVisible();
  await expect(
    main(page)
      .getByText(/injected by Lathe: org filter dropped/)
      .first(),
  ).toBeVisible();

  await noMergeOrDeploy(page);
});

test('altered evidence, report and patch are flagged instead of shown as fine', async ({
  page,
}) => {
  await runToEnd(page, { title: 'Doctored [fixture:tampered]', fault: true, outcome: 'Verified' });
  await page.getByRole('link', { name: 'Verification and evidence' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Verification of run');

  // The chain no longer links up, and the page says not to rely on it.
  const chain = page.getByTestId('chain-status');
  await expect(chain).toContainText('Chain broken');
  await expect(chain).toHaveAttribute('role', 'alert');

  // The latest report and the latest patch were changed after hashing: both are flagged.
  const failed = main(page).locator('[data-testid="hash-check"][data-ok="false"]');
  await expect(failed).toHaveCount(2);
  await expect(failed.first()).toContainText('Does not match');
  // The earlier, unaltered report and patch still match.
  await expect(main(page).locator('[data-testid="hash-check"][data-ok="true"]')).toHaveCount(2);
});

test('the delivery page shows the draft pull request and no way to merge or deploy', async ({
  page,
}) => {
  const runId = await runToEnd(page, { title: 'Delivered', fault: false, outcome: 'Verified' });
  await page.getByRole('link', { name: 'Delivery' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Delivery of run');

  const delivery = page.getByTestId('delivery');
  await expect(delivery).toContainText(`lathe/`);
  await expect(delivery).toContainText(runId);
  await expect(delivery).toContainText('Draft');
  const link = delivery.getByRole('link', { name: 'Pull request #7' });
  await expect(link).toHaveAttribute('href', /^https:\/\//);
  await expect(link).toHaveAttribute('rel', /noopener/);

  // The verified result is shown with its recomputed hash.
  await expect(hashChecks(page)).toHaveCount(1);
  await expect(hashChecks(page).first()).toHaveAttribute('data-ok', 'true');

  // Approval is shown as disabled, and the page says why. Merging happens on GitHub.
  await expect(page.getByTestId('approval-unavailable')).toContainText('cannot be recorded');
  const approve = page.getByRole('button', { name: 'Approve delivery' });
  const reject = page.getByRole('button', { name: 'Reject delivery' });
  await expect(approve).toBeDisabled();
  await expect(reject).toBeDisabled();
  await expect(page.getByRole('button', { name: /merge|deploy/i })).toHaveCount(0);
  await expect(main(page).getByText('never merges or deploys')).toBeVisible();
  await noMergeOrDeploy(page);
});

test('a run that has not passed verification has no delivery and says so', async ({ page }) => {
  await projectWithRun(page, { title: 'Not started', fault: false });
  const href = await main(page)
    .getByRole('row')
    .filter({ hasText: 'Planned' })
    .getByRole('link')
    .first()
    .getAttribute('href');
  const runId = (href ?? '').split('/').at(-1) ?? '';
  await open(page, `/deliveries/${runId}`);
  await expect(main(page).getByText('No delivery yet')).toBeVisible();
  await expect(main(page).getByText(/has not passed verification yet/)).toBeVisible();

  await open(page, `/verification/${runId}`);
  await expect(main(page).getByText('No verification has reported yet')).toBeVisible();
  await expect(
    main(page).getByText('No evidence has been recorded for this run yet.'),
  ).toBeVisible();
});

test('a role without the permission sees nothing, and the Engine refuses it too', async ({
  page,
}) => {
  const runId = await runToEnd(page, { title: 'Guarded', fault: false, outcome: 'Verified' });

  await signInAs(page, 'limited@lathe.test');
  for (const path of [`/verification/${runId}`, `/deliveries/${runId}`]) {
    await page.goto(path);
    await expect(main(page).getByRole('alert'), path).toContainText("You don't have access");
    await expect(page.getByText('Org B could read')).toHaveCount(0);
  }
  for (const part of ['verification', 'evidence', 'delivery', 'patches/0']) {
    const direct = await page.request.get(`/v1/runs/${runId}/${part}`);
    expect(direct.status(), part).toBe(403);
  }
});

test("another org's run is not found on either screen", async ({ page }) => {
  const runId = await runToEnd(page, { title: 'Private', fault: false, outcome: 'Verified' });

  await signInAs(page, 'ada@lathe.test', 'Globex');
  for (const path of [`/verification/${runId}`, `/deliveries/${runId}`]) {
    await open(page, path);
    await expect(main(page).getByRole('alert'), path).toContainText('Not found');
  }
  for (const part of ['verification', 'evidence', 'delivery', 'patches/0']) {
    const direct = await page.request.get(`/v1/runs/${runId}/${part}`);
    expect(direct.status(), part).toBe(404);
  }
});

test('a signed-out visitor is sent to sign-in', async ({ page }) => {
  for (const path of [
    '/verification/00000000-0000-4000-8000-000000000000',
    '/deliveries/00000000-0000-4000-8000-000000000000',
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in$/);
  }
});
