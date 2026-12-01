import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ALL_CLAIMS, DEMO_VIDEO_URL, HERO, REPO_URL, evidenceUrl } from './content';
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

  it('has no pricing, careers, blog or contact links', () => {
    render(<LandingPage />);
    const labels = [...document.querySelectorAll('a')].map((a) => a.textContent ?? '');
    expect(labels.filter((l) => /pricing|careers|blog|contact/i.test(l))).toEqual([]);
  });

  it('does not mention Kiro Crew (a development tool only)', () => {
    expect(pageText()).not.toMatch(/\bcrew\b/i);
  });

  it('renders the demo button only when a video URL is set', () => {
    expect(DEMO_VIDEO_URL).toBe('');
    expect(pageText()).not.toMatch(/watch demo/i);
  });

  it('has no invented numbers: no percentages or user counts', () => {
    expect(pageText()).not.toMatch(/\d+\s?%|\d+\+?\s(users|teams|customers)/i);
  });

  it('says honestly that the full loop is not recorded end to end yet', () => {
    expect(pageText()).toMatch(/has not been recorded yet/);
  });

  it('has the footer links only: GitHub, Docs, Architecture, Security, MIT License', () => {
    render(<LandingPage />);
    const labels = [...document.querySelectorAll('footer a')].map((a) => a.textContent);
    expect(labels).toEqual(['GitHub', 'Docs', 'Architecture', 'Security', 'MIT License']);
  });

  it('shows the status of every claim', () => {
    render(<LandingPage />);
    const shown = [...document.querySelectorAll('#status [data-status]')];
    // One entry per claim, each linking to its first evidence item.
    expect(shown.length).toBe(ALL_CLAIMS.length);
    expect(document.querySelectorAll('[data-status]').length).toBe(ALL_CLAIMS.length);
    const wrong = ALL_CLAIMS.filter((c) => {
      const group = document.querySelector(`#status [data-group="${c.status}"]`);
      const hrefs = [...(group?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
      return !hrefs.includes(evidenceUrl(c.evidence[0] ?? ''));
    }).map((c) => c.id);
    expect(wrong).toEqual([]);
  });

  it('has no per-card evidence toggles', () => {
    render(<LandingPage />);
    expect(document.querySelectorAll('details').length).toBe(0);
  });

  it('has the hero title as the only h1', () => {
    render(<LandingPage />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s.map((h) => h.textContent)).toEqual([HERO.title]);
    expect(HERO.title).toBe('Lathe: your Mini Software Factory');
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
          h === REPO_URL ||
          h.startsWith(`${REPO_URL}/`) ||
          h.startsWith(`${REPO_URL}#`)
        ),
    );
    expect(outside).toEqual([]);
  });
});

describe('accessibility and assets', () => {
  it('every image has an alt attribute, and meaningful ones are not empty', () => {
    render(<LandingPage />);
    const imgs = [...document.querySelectorAll('img')];
    expect(imgs.length).toBeGreaterThan(0);
    expect(imgs.filter((i) => !i.hasAttribute('alt'))).toEqual([]);
    expect(imgs.some((i) => (i.getAttribute('alt') ?? '').length > 10)).toBe(true);
  });

  it('every local image exists under public/', () => {
    render(<LandingPage />);
    const missing = [...document.querySelectorAll('img')]
      .map((i) => i.getAttribute('src') ?? '')
      .filter((s) => !existsSync(join(repoRoot, 'apps', 'workspace', 'public', s)));
    expect(missing).toEqual([]);
  });

  it('the stylesheet respects prefers-reduced-motion', () => {
    const css = readFileSync(join(here, 'page.module.css'), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });

  it('sign-in links to /sign-in', () => {
    render(<LandingPage />);
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/sign-in');
  });
});

describe('accessibility and assets', () => {
  it('every image has an alt attribute, and the hero mark has a description', () => {
    render(<LandingPage />);
    const imgs = [...document.querySelectorAll('img')];
    expect(imgs.length).toBeGreaterThan(0);
    expect(imgs.filter((i) => !i.hasAttribute('alt'))).toEqual([]);
    expect(imgs.some((i) => (i.getAttribute('alt') ?? '').length > 10)).toBe(true);
  });

  it('every local image exists under public/', () => {
    render(<LandingPage />);
    const missing = [...document.querySelectorAll('img')]
      .map((i) => i.getAttribute('src') ?? '')
      .filter((s) => !existsSync(join(repoRoot, 'apps', 'workspace', 'public', s)));
    expect(missing).toEqual([]);
  });

  it('the stylesheet respects prefers-reduced-motion', () => {
    const css = readFileSync(join(here, 'page.module.css'), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });

  it('sign-in links to /sign-in', () => {
    render(<LandingPage />);
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/sign-in');
  });
});

describe('planted bug section', () => {
  it('shows the scare, the injected label, the resolution and the real status', () => {
    const text = pageText();
    expect(text).toContain("Boo. Org B can read Org A's tickets.");
    expect(text).toContain('injected by Lathe');
    for (const step of ['Gate caught it', 'Kiro repaired it', 'Fresh verifier passed']) {
      expect(text).toContain(step);
    }
    expect(text).toContain('Human approved the draft PR');
    expect(text).toContain('This is the demo loop. A full run with real Kiro is being recorded.');
    // The honest status of the whole loop is in the status strip.
    expect(document.querySelector('#status [data-status="in-progress"]')).not.toBeNull();
  });

  it('disables every animation under reduced motion', () => {
    const css = readFileSync(join(here, 'page.module.css'), 'utf8');
    const block = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(block).toMatch(/\.heroMark/);
    expect(block).toMatch(/\.scareGhost/);
    const animated = [
      ...css.slice(0, css.indexOf('prefers-reduced-motion')).matchAll(/^\s*animation:\s*(\w+)/gm),
    ].map((m) => m[1]);
    expect(animated.sort()).toEqual(['bob', 'float']);
  });

  it('the hero logo has no reflection image and blends away its black background', () => {
    render(<LandingPage />);
    const hero = document.querySelector('#product');
    expect(hero?.querySelectorAll('img').length).toBe(1);
    const css = readFileSync(join(here, 'page.module.css'), 'utf8');
    expect(css).toMatch(/\.heroMark\s*\{[^}]*mix-blend-mode:\s*lighten/);
  });
});

describe('no Engine calls from marketing routes', () => {
  const files = readdirSync(here).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.tsx'));

  it('marketing route files do not fetch, stream or reference the Engine API', () => {
    const offenders = files.flatMap((f) => {
      const text = readFileSync(join(here, f), 'utf8');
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

  it('marketing route files import only content, styles, UI components and Next types', () => {
    const imports = files.flatMap((f) =>
      [...readFileSync(join(here, f), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? ''),
    );
    const allowed =
      /^(\.\/content|\.\/icons|\.\/page\.module\.css|\.\.\/\.\.\/components\/ui|next|next\/image)$/;
    expect(imports.filter((i) => !allowed.test(i))).toEqual([]);
  });
});
