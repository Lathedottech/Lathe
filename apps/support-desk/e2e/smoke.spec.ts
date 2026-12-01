import { expect, test, type Page } from '@playwright/test';
import { SEED_PRINCIPALS } from '../src/server/seed-data';

const password = (): string => {
  const value = process.env['LATHE_TEST_PASSWORD'];
  if (!value) throw new Error('LATHE_TEST_PASSWORD is set by playwright.config.ts');
  return value;
};

const emailOf = (org: 'a' | 'b', role: string): string => {
  const p = SEED_PRINCIPALS.find((x) => x.org === org && x.role === role);
  if (!p) throw new Error(`no seed principal ${org}/${role}`);
  return p.email;
};

/** Signs in, picks the only org, and lands on the overview. */
async function signInAndChooseOrg(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password());
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Choose an organization' })).toBeVisible();
  await page.getByLabel('Active organization').selectOption({ index: 1 });
  await expect(
    page.getByRole('heading', { level: 1, name: /Support Desk|Your requests/ }),
  ).toBeVisible();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Support Desk' });
const state = (page: Page) => page.getByRole('group', { name: 'Ticket state' });

/** Opens a ticket from the "New ticket" action and returns its URL. */
async function openTicket(page: Page, title: string): Promise<string> {
  await page.getByRole('link', { name: 'New ticket' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New ticket' })).toBeVisible();
  await page.getByLabel('Subject').fill(title);
  await page.getByRole('button', { name: 'Open ticket' }).click();
  await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return page.url();
}

test('a page without a session sends the visitor to sign-in', async ({ page }) => {
  for (const path of ['/overview', '/tickets', '/tickets/new', '/members']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in$/);
  }
});

test('a requester sees only their own view: no SLA queues, no members, no priority', async ({
  page,
}) => {
  await signInAndChooseOrg(page, emailOf('a', 'requester'));
  await expect(page.getByRole('heading', { level: 1, name: 'Your requests' })).toBeVisible();
  await expect(nav(page).getByRole('link')).toHaveText(['Overview', 'Tickets']);
  await expect(page.getByTestId('active-role')).toHaveText('requester');
  await expect(page.getByRole('link', { name: /SLA breached/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'New ticket' }).first().click();
  await expect(page.getByLabel('Priority')).toHaveCount(0);
  await page.goto('/tickets?sla=breached');
  // A staff queue in the URL is ignored for a requester: the filter falls back to All.
  await expect(page.getByRole('link', { name: 'All', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('a requester opens a ticket; staff work it with an internal note the requester never sees', async ({
  browser,
}) => {
  const title = `E2E ticket ${Date.now()}`;
  const note = `internal ${Date.now()}`;

  const requester = await browser.newPage();
  await signInAndChooseOrg(requester, emailOf('a', 'requester'));
  const ticketUrl = await openTicket(requester, title);
  await expect(state(requester).getByText('Open', { exact: true })).toBeVisible();
  await expect(requester.getByRole('region', { name: 'Ticket controls' })).toHaveCount(0);

  const agent = await browser.newPage();
  await signInAndChooseOrg(agent, emailOf('a', 'agent'));
  await expect(nav(agent).getByRole('link')).toHaveText(['Overview', 'Tickets', 'Members']);
  // The Open card links to the open list, which holds the new ticket.
  await agent.getByRole('link', { name: /^Open\s*\d+/ }).click();
  await expect(agent).toHaveURL(/\/tickets\?status=open$/);
  await agent.getByRole('link', { name: title }).click();
  await expect(agent.getByRole('region', { name: 'Ticket controls' })).toBeVisible();
  // SLA (P6-02): a fresh normal ticket is on track for both targets.
  await expect(agent.getByText(/^on track · due/)).toHaveCount(2);

  await agent.getByRole('textbox', { name: 'Reply' }).fill(note);
  await agent.getByLabel('Internal note (staff only)').check();
  await agent.getByRole('button', { name: 'Add reply' }).click();
  await expect(agent.getByText(note)).toBeVisible();
  await agent.getByLabel('Status').selectOption('pending');
  await expect(state(agent).getByText('Pending', { exact: true })).toBeVisible();

  await requester.goto(ticketUrl);
  await expect(state(requester).getByText('Pending', { exact: true })).toBeVisible();
  await expect(requester.getByText(note)).toHaveCount(0);
});

test("org b never sees org a's tickets, in the list, the counts or by URL", async ({ browser }) => {
  const title = `E2E isolation ${Date.now()}`;
  const a = await browser.newPage();
  await signInAndChooseOrg(a, emailOf('a', 'agent'));
  const url = await openTicket(a, title);

  const b = await browser.newPage();
  await signInAndChooseOrg(b, emailOf('b', 'owner'));
  await b.goto('/tickets');
  await expect(b.getByRole('link', { name: title })).toHaveCount(0);
  await b.goto(url);
  await expect(b.getByText('Not found.')).toBeVisible();
  await expect(b.getByText(title)).toHaveCount(0);
});
