import { expect, type Page } from '@playwright/test';

/**
 * Shared steps of the Workspace e2e. Users and orgs are those of the Engine fixture
 * (`fake-engine.mjs`): an operator who submits and starts runs, an approver who decides,
 * an owner who can do both, and a viewer (Ada in Globex).
 */
export const PASSWORD = process.env['LATHE_E2E_PASSWORD'] ?? '';

export const main = (page: Page) => page.locator('#main');

/** Waits for hydration, so a click is never a native form submit. */
export async function open(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
}

export async function signInAs(page: Page, email: string, org = 'Acme') {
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
export async function createProject(page: Page): Promise<string> {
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

export async function submitSpec(page: Page, title: string) {
  await page.getByLabel('Title').fill(title);
  await page
    .getByLabel('Specification (Markdown)')
    .fill(`# ${title}\n\nArticles are scoped to the org.`);
  await page.getByRole('button', { name: 'Submit specification' }).click();
  await expect(main(page).getByRole('link', { name: title })).toBeVisible();
}

/**
 * The operator creates a project and submits a spec, the approver approves it, and the
 * operator starts a run. Returns the project page URL, with the run listed in its table.
 */
export async function projectWithRun(
  page: Page,
  options: { title: string; fault: boolean },
): Promise<string> {
  await signInAs(page, 'operator@lathe.test');
  await createProject(page);
  const projectUrl = page.url();
  await submitSpec(page, options.title);
  await main(page).getByRole('link', { name: options.title }).click();
  await page.waitForLoadState('networkidle');
  const specUrl = page.url();

  await signInAs(page, 'approver@lathe.test');
  await open(page, specUrl);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Approval recorded.' })).toBeVisible();

  await signInAs(page, 'operator@lathe.test');
  await open(page, projectUrl);
  if (options.fault) {
    await page.getByLabel('Demo run').check();
    await page.getByLabel(/drop-tenant-filter/).check();
  }
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(main(page).getByRole('row').filter({ hasText: 'Planned' })).toBeVisible();
  return projectUrl;
}

/** Opens the first run of the project page. */
export async function openFirstRun(page: Page) {
  await main(page)
    .getByRole('row')
    .filter({ hasText: 'Planned' })
    .getByRole('link')
    .first()
    .click();
  // No network-idle wait here: the open event stream keeps the page "busy" by design.
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Factory run');
}
