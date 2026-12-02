// Screenshot loop for UI review. Run: node apps/workspace/e2e/screens.mjs
// Reads the demo password from %TEMP%\demo\setup.txt and never prints it.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.WORKSPACE_URL ?? 'http://localhost:3000';
const tmp = process.env.TEMP ?? '.';
const out = join(tmp, 'ui-ws');
mkdirSync(out, { recursive: true });

function readPassword() {
  const text = readFileSync(join(tmp, 'demo', 'setup.txt'), 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const email = 'submitter@demo.test';
  const tokens = (l) => l.split(/[\s:|,=;"']+/).filter(Boolean);
  const pick = (l, keyRe) => {
    const t = tokens(l);
    const i = t.findIndex((x) => keyRe.test(x));
    return i >= 0 ? t[i + 1] : undefined;
  };
  // JSON file?
  try {
    const j = JSON.parse(text);
    const flat = JSON.stringify(j);
    const m = flat.match(/"(?:submitter[^"]*|password|pw)"\s*:\s*"([^"]+)"/i);
    if (m?.[1] && !m[1].includes('@')) return m[1];
  } catch {}
  for (const l of lines) {
    if (l.includes(email)) {
      const t = tokens(l).filter((x) => x !== email && !/^(email|user|username|password|pw|pass|submitter)$/i.test(x));
      const v = pick(l, /^(password|pw|pass)$/i) ?? t[t.length - 1];
      if (v) return v;
    }
  }
  for (const l of lines) {
    const v = pick(l, /^(password|pw|pass|demo_password)$/i);
    if (v) return v;
  }
  for (const l of lines) {
    if (/pass/i.test(l)) {
      const t = tokens(l);
      if (t.length > 1) return t[t.length - 1];
    }
  }
  const solo = lines.flatMap(tokens);
  if (solo.length === 1) return solo[0];
  console.log('parse failed: lines=', lines.length, 'hasEmail=', text.includes(email), 'hasPasswordWord=', /pass/i.test(text));
  throw new Error('password not found in setup.txt');
}

const issues = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) issues.push(`[${tag}] console.${m.type()}: ${m.text().slice(0, 400)}`);
  });
  page.on('pageerror', (e) => issues.push(`[${tag}] pageerror: ${String(e.message).slice(0, 400)}`));
}

const browser = await chromium.launch();
const viewport = { width: 1440, height: 900 };

const anon = await browser.newContext({ viewport });
const p0 = await anon.newPage();
watch(p0, 'sign-in');
await p0.goto(`${base}/sign-in`, { waitUntil: 'load' });
await p0.screenshot({ path: join(out, 'sign-in.png') });
await anon.close();

const ctx = await browser.newContext({ viewport });
const page = await ctx.newPage();
watch(page, 'app');
await page.goto(`${base}/sign-in`, { waitUntil: 'load' });
await page.getByLabel('Email').fill('submitter@demo.test');
await page.getByLabel('Password').fill(readPassword());
await Promise.all([
  page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 20000 }).catch(() => {}),
  page.getByRole('button', { name: /sign in/i }).click(),
]);
await page.waitForTimeout(1500);
console.log('after sign-in url:', new URL(page.url()).pathname);
if (new URL(page.url()).pathname.startsWith('/sign-in')) {
  console.log('sign-in alert:', (await page.getByRole('alert').first().textContent({ timeout: 2000 }).catch(() => 'none')));
  await page.screenshot({ path: join(out, 'sign-in-failed.png') });
  await browser.close();
  process.exit(1);
}

async function shot(name, path) {
  await page.goto(`${base}${path}`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(out, `${name}.png`) });
}
await shot('overview', '/overview');
await shot('projects', '/projects');
const href = await page
  .locator('a[href^="/projects/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
if (href) await shot('project', href);
else console.log('no project link found');
await shot('agents', '/agents');
await shot('runs', '/runs');
await shot('specifications', '/specifications');

await browser.close();
console.log([...new Set(issues)].join('\n') || 'no console issues');
console.log('screens in', out);
