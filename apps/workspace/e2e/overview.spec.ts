import { expect, test, type Page } from '@playwright/test';

/**
 * Workspace dashboard and shell redesign, against the Engine fixture (`fake-engine.mjs`).
 * Ada is owner in Acme, which has one seeded project and no run.
 */
const PASSWORD = process.env['LATHE_E2E_PASSWORD'] ?? '';

async function signInAcme(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('ada@lathe.test');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Organization').selectOption({ label: 'Acme' });
  await expect(page.getByTestId('active-role')).toHaveText('owner');
}

test('the dashboard shows the Engine counts and the real project', async ({ page }) => {
  await signInAcme(page);
  await page.goto('/overview');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Workspace');
  const summary = page.getByRole('region', { name: 'Summary' });
  await expect(summary.getByRole('article')).toHaveCount(4);
  // One seeded project, nothing running, nothing to approve, no verification yet.
  await expect(summary.getByRole('article').nth(0).locator('p').first()).toHaveText('1');
  await expect(summary.getByRole('article').nth(1).locator('p').first()).toHaveText('0');
  await expect(page.getByRole('link', { name: 'Open' })).toHaveAttribute(
    'href',
    '/projects/0d000000-0000-4000-8000-000000000001',
  );
  await expect(
    page.getByText('No run yet. Runs start from an approved specification.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create project' })).toBeVisible();
});

test('Control K opens the command palette over the real sections and projects', async ({
  page,
}) => {
  await signInAcme(page);
  await page.goto('/overview');
  await page.waitForLoadState('networkidle');
  const palette = page.locator('dialog');
  await page.keyboard.press('Control+k');
  await expect(palette).toHaveAttribute('open', '');
  await page.keyboard.type('support');
  await expect(palette.getByRole('link', { name: /Support Desk KB/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(palette).not.toHaveAttribute('open', '');
});

test('on a phone the sidebar opens from the menu button and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAcme(page);
  await page.goto('/overview');
  const sidebar = page.locator('#workspace-sidebar');
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await expect(sidebar).toHaveAttribute('data-open', 'false');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar).toHaveAttribute('data-open', 'true');
  await page.keyboard.press('Escape');
  await expect(sidebar).toHaveAttribute('data-open', 'false');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
