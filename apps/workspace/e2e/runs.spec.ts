import { expect, test, type Page } from '@playwright/test';
import { main, open, openFirstRun, projectWithRun, signInAs } from './helpers';

/**
 * Live run screen (P9-05). The events come from the Engine FIXTURE (`fake-engine.mjs`), a
 * scripted run that follows the C4 `RunEvent` shapes. This is not an Engine run. Every run
 * stream is cut once by the fixture, so each test also proves the page resumes where it stopped.
 */
const stage = (page: Page, id: string) => page.locator(`[data-stage="${id}"]`);

/**
 * Watches the event-stream requests of the page. `allHeaders()` is needed: the browser adds
 * `Last-Event-ID` itself on a reconnect, and `headers()` does not include such headers.
 */
function watchStreams(page: Page) {
  const pending: Promise<{ url: string; lastEventId: string | undefined }>[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/events'))
      pending.push(r.allHeaders().then((h) => ({ url: r.url(), lastEventId: h['last-event-id'] })));
  });
  return () => Promise.all(pending);
}

test('a demo run with the injected fault is caught, repaired and verified again', async ({
  page,
}) => {
  await projectWithRun(page, { title: 'Articles', fault: true });
  const streamsSeen = watchStreams(page);
  await openFirstRun(page);

  // Ends waiting for the delivery approval, with the repaired run's stages in order.
  await expect(page.getByTestId('run-outcome')).toContainText('Verified', { timeout: 20_000 });
  await expect(stage(page, 'verify')).toHaveAttribute('data-status', 'failed');
  await expect(stage(page, 'repair')).toHaveAttribute('data-status', 'done');
  await expect(stage(page, 'verify-again')).toHaveAttribute('data-status', 'done');
  await expect(stage(page, 'draft-pr')).toHaveAttribute('data-status', 'active');
  await expect(page.getByTestId('repair-counter')).toHaveText('1 of 3');

  // The red card shows the real gate result and the label.
  const card = page.getByTestId('failure-tenant-isolation');
  await expect(card).toContainText('Org B could read 3 tickets that belong to Org A');
  await expect(card).toContainText('apps/support-desk/src/tickets/list.ts:42');
  await expect(card).toContainText('injected by Lathe');
  await expect(page.getByTestId('fault-label')).toContainText('injected by Lathe');
  await expect(page.getByText('Verification after repair 1')).toBeVisible();

  // The stream was cut once and resumed with Last-Event-ID: no repeated or missing update.
  const streams = await streamsSeen();
  expect(streams.length).toBeGreaterThanOrEqual(2);
  expect(streams[0]?.lastEventId).toBeUndefined();
  expect(streams[1]?.lastEventId).toMatch(/^\d+$/);
  await expect(page.locator('[data-gate]')).toHaveCount(14);
  // Each agent message appears once in the log. Both copies of a replayed message would sit in
  // the same block, so count the occurrences in the text instead of counting elements.
  const log = (await main(page).locator('pre code').first().textContent()) ?? '';
  expect(log.match(/Adding the article model and its routes\./g)).toHaveLength(1);
  expect(log.match(/Restoring the org filter in the ticket query\./g)).toHaveLength(1);
  expect(log.match(/turn ended: end_turn/g)).toHaveLength(2);
});

test('a run without a fault passes the first check and needs no repair', async ({ page }) => {
  await projectWithRun(page, { title: 'Clean articles', fault: false });
  await openFirstRun(page);
  await expect(page.getByTestId('run-outcome')).toContainText('Verified', { timeout: 20_000 });
  await expect(stage(page, 'repair')).toHaveAttribute('data-status', 'skipped');
  await expect(stage(page, 'verify-again')).toHaveAttribute('data-status', 'skipped');
  await expect(page.getByTestId('repair-counter')).toHaveText('0 of 3');
  await expect(page.getByTestId('fault-label')).toHaveCount(0);
  await expect(page.locator('[data-testid^="failure-"]')).toHaveCount(0);
  await expect(page.locator('[data-gate]')).toHaveCount(7);
});

test('a run that cannot be repaired ends failed and shows the failure evidence', async ({
  page,
}) => {
  await projectWithRun(page, { title: 'Stubborn articles [fixture:unrepaired]', fault: true });
  await openFirstRun(page);
  await expect(page.getByTestId('run-outcome')).toContainText('Run failed', { timeout: 30_000 });
  await expect(page.getByTestId('repair-counter')).toHaveText('3 of 3');
  await expect(stage(page, 'repair')).toHaveAttribute('data-status', 'failed');
  await expect(stage(page, 'draft-pr')).toHaveAttribute('data-status', 'skipped');
  await expect(page.getByTestId('failure-tenant-isolation')).toHaveCount(4);
  await expect(page.getByText('The run ended. No more updates will arrive.')).toBeVisible();
});

test('a run of another org is not found, and its stream is refused by the Engine', async ({
  page,
}) => {
  await projectWithRun(page, { title: 'Private articles', fault: false });
  const runPath = await main(page)
    .getByRole('row')
    .filter({ hasText: 'Planned' })
    .getByRole('link')
    .first()
    .getAttribute('href');
  expect(runPath).toMatch(/^\/runs\/[0-9a-f-]{36}$/);
  const runId = (runPath ?? '').split('/').at(-1) ?? '';

  await signInAs(page, 'ada@lathe.test', 'Globex');
  await open(page, runPath ?? '/runs');
  await expect(main(page).getByRole('alert')).toContainText('Not found');
  await expect(page.getByText('Private articles')).toHaveCount(0);

  const stream = await page.request.get(`/v1/runs/${runId}/events`);
  expect(stream.status()).toBe(404);
});

test('a signed-out visitor is sent to sign-in instead of seeing a run', async ({ page }) => {
  await page.goto('/runs/00000000-0000-4000-8000-000000000000');
  await expect(page).toHaveURL(/\/sign-in$/);
});
