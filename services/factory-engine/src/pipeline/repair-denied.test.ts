import { describe, expect, it } from 'vitest';
import { isRepairDeniedPath, touchedPaths, UNPARSEABLE_PATH } from './repair-denied.js';

const hdr = (a: string, b: string): string =>
  `diff --git ${a} ${b}\n--- ${a}\n+++ ${b}\n@@ -1 +1 @@\n-x\n+y\n`;

describe('repair deny-list hardening', () => {
  it('quoted unicode test path is denied', () => {
    const q = '"a/tests/\\303\\251.test.ts"';
    const paths = touchedPaths(hdr(q, q.replace('a/', 'b/')), []);
    expect(paths).toContain('tests/\u00e9.test.ts');
    expect(paths.some(isRepairDeniedPath)).toBe(true);
  });
  it('unparseable header fails closed', () => {
    const paths = touchedPaths('diff --git "a/x\\q" "b/x"\n', []);
    expect(paths).toContain(UNPARSEABLE_PATH);
    expect(paths.some(isRepairDeniedPath)).toBe(true);
  });
  it('rename from src into tests is denied', () => {
    const d =
      'diff --git a/src/a.ts b/tests/a.ts\nsimilarity index 100%\nrename from src/a.ts\nrename to tests/a.ts\n';
    expect(touchedPaths(d, []).some(isRepairDeniedPath)).toBe(true);
  });
  it('path with newline is denied', () => {
    expect(isRepairDeniedPath('src/a\n/x.ts')).toBe(true);
    expect(isRepairDeniedPath('src/a\0.ts')).toBe(true);
  });
  it.each([
    'Foo.Test.ts',
    'apps/x/src/../tests/a.test.ts',
    'apps/x//tests\\a.test.ts',
    'apps/x/./tests/a.ts',
    '../outside.ts',
    'pnpm-lock.yaml',
    'apps/x/package-lock.json',
    'a/yarn.lock',
    'a/npm-shrinkwrap.json',
    '.gitattributes',
    '.gitmodules',
    '.git/config',
    'apps/x/.npmrc',
  ])('denies %s', (p) => {
    expect(isRepairDeniedPath(p)).toBe(true);
  });
  it('a normal source fix passes', () => {
    const d = hdr('a/apps/x/src/kb/read.ts', 'b/apps/x/src/kb/read.ts');
    expect(touchedPaths(d, ['apps/x/src/kb/read.ts']).some(isRepairDeniedPath)).toBe(false);
  });
  it('a removed line starting with "-- " inside a hunk is not read as a header', () => {
    const d = hdr('a/src/a.ts', 'b/src/a.ts') + '--- not a header\n+++ also not\n';
    expect(touchedPaths(d, []).some(isRepairDeniedPath)).toBe(false);
  });
});
