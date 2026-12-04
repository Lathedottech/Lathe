import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * Public landing page (P9-01) in a real browser, at desktop and mobile widths.
 * The page is static: no Engine call is allowed while it loads or while a visitor uses it.
 */
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

/** Every request the page makes to the Engine API or the auth routes. */
function watchEngine(page: Page) {
  const calls: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/v1/') || path.startsWith('/auth/')) calls.push(`${r.method()} ${path}`);
  });
  return calls;
}

for (const vp of VIEWPORTS) {
  test.describe(`landing at ${vp.name} width`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('renders every section without a horizontal scroll bar', async ({ page }) => {
      const engine = watchEngine(page);
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Build, verify and deliver applications with AI agents',
      );
      for (const id of ['how-it-works', 'kiroween', 'kiro']) {
        await expect(page.locator(`#${id}`), id).toBeAttached();
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      expect(engine).toEqual([]);

      // Kept outside the repository, for a visual check of the design.
      await page.screenshot({
        path: join(tmpdir(), 'lathe-landing', `${vp.name}.png`),
        fullPage: true,
      });
    });

    test('in-page links reach their section, and none of them calls the Engine', async ({
      page,
    }) => {
      const engine = watchEngine(page);
      await page.goto('/');
      const nav =
        vp.name === 'mobile'
          ? page.getByRole('navigation', { name: 'Main, small screens' })
          : page.getByRole('navigation', { name: 'Main' });
      if (vp.name === 'mobile') await page.locator('summary', { hasText: 'Menu' }).click();
      await nav.getByRole('link', { name: 'Solutions' }).click();
      await expect(page).toHaveURL(/#solutions$/);
      await expect(page.locator('#solutions')).toBeInViewport();
      expect(engine).toEqual([]);
    });
  });
}

test('the navigation is reachable with the keyboard and focus is visible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  const outline = await skip.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('motion is off when the visitor asks for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const cube = page.locator('[class*="heroFloat"]');
  await expect(cube).toHaveCSS('animation-name', 'none');
});

test('the brand logo loads from public/ at every place it appears', async ({ page }) => {
  await page.goto('/');
  const logos = page.locator('img[src="/brand/lathe-logo.png"]');
  await expect(logos).toHaveCount(3);
  for (const img of await logos.all()) {
    const size = await img.evaluate((el: HTMLImageElement) => el.naturalWidth);
    expect(size).toBe(512);
  }
});

test('the page has no pricing, no demo button and no sign-in', async ({ page }) => {
  await page.goto('/');
  const text = (await page.locator('body').textContent()) ?? '';
  expect(text).not.toMatch(/pric(e|ing)|per month|free trial/i);
  await expect(page.getByRole('link', { name: /watch demo/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(0);
});
