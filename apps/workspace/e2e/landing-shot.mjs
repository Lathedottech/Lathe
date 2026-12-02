import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join as j } from 'node:path';

// playwright is not a direct dependency of this package; resolve it from the pnpm store.
const require = createRequire(import.meta.url);
const { chromium } = require(
  j(process.cwd(), '..', '..', 'node_modules', '.pnpm', 'playwright@1.65.1', 'node_modules', 'playwright'),
);
import { join } from 'node:path';

const out = join(process.env.TEMP ?? '.', 'ui-land');
mkdirSync(out, { recursive: true });
const base = process.env.LANDING_URL ?? 'http://localhost:3000/';
const browser = await chromium.launch();
for (const [name, width, height] of [
  ['desktop', 1440, 900],
  ['mobile', 390, 844],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`[${name}] console error: ${m.text()}`);
  });
  page.on('pageerror', (e) => console.log(`[${name}] page error: ${e.message}`));
  await page.goto(base, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log('done');
