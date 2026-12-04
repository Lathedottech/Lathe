import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ALL_CLAIMS, HERO, REPO_URL, SOLUTIONS } from './content';
import LandingPage from './page';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..', '..', '..');

afterEach(cleanup);

function pageText(): string {
  render(<LandingPage />);
  return document.body.textContent ?? '';
}

describe('claims (docs/design/landing-claims.md)', () => {
  it('every evidence path exists in the repository', () => {
    const missing = ALL_CLAIMS.flatMap((c) =>
      c.evidence
        .filter((e) => !e.startsWith('https://'))
        .filter((e) => !existsSync(join(repoRoot, e)))
        .map((e) => `${c.id}: ${e}`),
    );
    expect(missing).toEqual([]);
  });

  it('only in-review claims may cite a pull request instead of a file', () => {
    const offenders = ALL_CLAIMS.filter(
      (c) => c.status !== 'in-progress' && c.evidence.some((e) => e.startsWith('https://')),
    ).map((c) => c.id);
    expect(offenders).toEqual([]);
  });

  it('every claim has evidence and a unique id', () => {
    expect(ALL_CLAIMS.filter((c) => c.evidence.length === 0).map((c) => c.id)).toEqual([]);
    const ids = ALL_CLAIMS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('landing-claims.md lists every claim id with its status', () => {
    const doc = readFileSync(join(repoRoot, 'docs', 'design', 'landing-claims.md'), 'utf8');
    const label = { built: 'Built and tested', 'in-progress': 'In review', planned: 'Planned' };
    const rows = new Map(
      [...doc.matchAll(/^\| `([a-z0-9-]+)` \|[^|]*\| ([^|]+) \|/gm)].map((m) => [
        m[1] ?? '',
        (m[2] ?? '').trim(),
      ]),
    );
    const problems = ALL_CLAIMS.filter((c) => rows.get(c.id) !== label[c.status]).map(
      (c) => `${c.id}: page says "${label[c.status]}", doc says "${rows.get(c.id) ?? 'missing'}"`,
    );
    expect(problems).toEqual([]);
  });
});

describe('content rules', () => {
  it('has no pricing', () => {
    expect(pageText()).not.toMatch(/pric(e|ing)|\$\s?\d|per month|\/mo\b|subscription|free trial/i);
  });

  it('makes no production-ready or deployment claim', () => {
    expect(pageText()).not.toMatch(/production[- ]ready|deploy/i);
  });

  it('has the hero title as the only h1', () => {
    render(<LandingPage />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s.map((h) => h.textContent)).toEqual([HERO.title]);
  });

  it('shows the task hero line "Your Mini Software Factory" in the hero', () => {
    render(<LandingPage />);
    const hero = screen.getByRole('region', { name: HERO.title });
    expect(hero.textContent).toContain('Your Mini Software Factory');
  });

  it('shows Watch demo as a disabled control, not a link, until the video exists', () => {
    render(<LandingPage />);
    const control = screen.getByText(/^Watch demo/);
    expect(control.closest('a')).toBeNull();
    expect(control.closest('[aria-disabled="true"]')).not.toBeNull();
  });
});

describe('links', () => {
  function links(): string[] {
    render(<LandingPage />);
    return [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
  }

  it('every in-page anchor points at an element on the page', () => {
    const hrefs = links();
    const broken = hrefs
      .filter((h) => h.startsWith('#'))
      .filter((h) => !document.getElementById(h.slice(1)));
    expect(broken).toEqual([]);
  });

  it('every repository link points at a file or folder that exists', () => {
    const prefix = `${REPO_URL}/`;
    const broken = links()
      .filter((h) => /^https:\/\/github\.com\/Lathedottech\/Lathe\/(blob|tree)\/main\//.test(h))
      .map((h) => h.slice(prefix.length).replace(/^(blob|tree)\/main\//, ''))
      .filter((p) => !existsSync(join(repoRoot, p)));
    expect(broken).toEqual([]);
  });

  it('links only to the page itself or the Lathe repository', () => {
    const outside = links().filter(
      (h) =>
        !(
          h.startsWith('#') ||
          h === '/' ||
          h === '/sign-in' ||
          SOLUTIONS.apps.some((app) => app.href === h) ||
          h === REPO_URL ||
          h.startsWith(`${REPO_URL}/`) ||
          h.startsWith(`${REPO_URL}#`)
        ),
    );
    expect(outside).toEqual([]);
  });
});

describe('no Engine calls from marketing routes', () => {
  const sources = (dir: string) =>
    readdirSync(dir)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => join(dir, f));
  const files = sources(here);
  /** The page's own components get the same checks as the route files. */
  const componentDir = join(here, '..', '..', 'components', 'marketing');
  const components = sources(componentDir);

  it('scans the route files and the marketing components', () => {
    // Guards the checks below: an empty list would make them pass without looking at anything.
    expect(files.length).toBeGreaterThanOrEqual(2);
    expect(components.length).toBeGreaterThanOrEqual(6);
  });

  it('marketing route files and components do not fetch, stream or reference the Engine API', () => {
    const offenders = [...files, ...components].flatMap((f) => {
      const text = readFileSync(f, 'utf8');
      return [
        /\bfetch\s*\(/,
        /EventSource/,
        /XMLHttpRequest/,
        /['"`]\/v1\//,
        /process\.env/,
        /['"]use client['"]/,
      ]
        .filter((re) => re.test(text))
        .map((re) => `${f}: ${re}`);
    });
    expect(offenders).toEqual([]);
  });

  const importsOf = (f: string) =>
    [...readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? '');

  it('marketing route files import only content, the marketing components and Next types', () => {
    const allowed =
      /^(\.\/content|\.\.\/\.\.\/components\/marketing(\/marketing\.module\.css)?|next)$/;
    expect(files.flatMap(importsOf).filter((i) => !allowed.test(i))).toEqual([]);
  });

  it('marketing components import only each other, their styles, React types and content types', () => {
    const allowed =
      /^(\.\/[a-z-]+|\.\/marketing\.module\.css|react|\.\.\/\.\.\/app\/\(marketing\)\/content)$/;
    expect(components.flatMap(importsOf).filter((i) => !allowed.test(i))).toEqual([]);
    // From the content file they may import types only, so copy cannot bypass the page.
    const valueImports = components.filter((f) =>
      /^import (?!type )[^;]*from '\.\.\/\.\.\/app\/\(marketing\)\/content'/m.test(
        readFileSync(f, 'utf8'),
      ),
    );
    expect(valueImports).toEqual([]);
  });
});
