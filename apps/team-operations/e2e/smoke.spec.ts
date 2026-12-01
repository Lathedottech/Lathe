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
  await expect(page.getByRole('heading', { level: 1, name: 'Team Operations' })).toBeVisible();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Team Operations' });
const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('a page without a session sends the visitor to sign-in', async ({ page }) => {
  for (const path of ['/overview', '/teams', '/members']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in$/);
  }
});

test('a manager builds a team, a project and moves a task; a member sees it, a guest does not', async ({
  browser,
}) => {
  const stamp = Date.now();
  const team = `Team ${stamp}`;
  const project = `Project ${stamp}`;
  const task = `Task ${stamp}`;

  const manager = await browser.newPage();
  await signInAndChooseOrg(manager, emailOf('a', 'manager'));
  await expect(manager.getByTestId('active-role')).toHaveText('manager');
  await nav(manager).getByRole('link', { name: 'Teams' }).click();
  await manager.getByLabel('Team name').fill(team);
  await manager.getByRole('button', { name: 'Create team' }).click();
  await manager.getByRole('link', { name: new RegExp(team) }).click();
  await manager.getByLabel('Project name').fill(project);
  await manager.getByRole('button', { name: 'Create project' }).click();
  await manager.getByRole('link', { name: project }).click();
  await expect(manager).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  const projectUrl = manager.url();
  await expect(manager.getByRole('heading', { level: 1, name: project })).toBeVisible();

  await manager.getByLabel('Task', { exact: true }).fill(task);
  await manager.getByRole('button', { name: 'Add task' }).click();
  await expect(column(manager, 'To do').getByText(task)).toBeVisible();
  await manager.getByLabel(`Status of ${task}`).selectOption('doing');
  await expect(column(manager, 'In progress').getByText(task)).toBeVisible();
  await expect(column(manager, 'To do').getByText(task)).toHaveCount(0);

  // The overview counts the task in its team's card.
  await nav(manager).getByRole('link', { name: 'Overview' }).click();
  await expect(
    manager.getByRole('link', { name: new RegExp(`${team}.*1 project · 1 open task`) }),
  ).toBeVisible();

  const member = await browser.newPage();
  await signInAndChooseOrg(member, emailOf('a', 'member'));
  await expect(member.getByRole('button', { name: 'Create team' })).toHaveCount(0);
  await member.goto(projectUrl);
  await expect(column(member, 'In progress').getByText(task)).toBeVisible();
  await expect(member.getByRole('button', { name: `Delete ${task}` })).toHaveCount(0);

  const guest = await browser.newPage();
  await signInAndChooseOrg(guest, emailOf('a', 'guest'));
  await expect(nav(guest).getByRole('link')).toHaveText(['Overview', 'Teams']);
  await expect(guest.getByRole('link', { name: new RegExp(team) })).toHaveCount(0);
  await guest.goto(projectUrl);
  await expect(guest.getByText(task)).toHaveCount(0);

  const other = await browser.newPage();
  await signInAndChooseOrg(other, emailOf('b', 'owner'));
  await other.goto(projectUrl);
  await expect(other.getByText('Not found.')).toBeVisible();
  await expect(other.getByText(task)).toHaveCount(0);
});
