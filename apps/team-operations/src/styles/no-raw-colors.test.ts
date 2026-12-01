import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The Team Operations UI uses tokens only (task P7-04, handoff "no hard-coded colors").
 * Same rules as `apps/workspace/src/styles/raw-colors.ts`; apps cannot import the
 * Workspace, so the check is repeated here.
 */
const HEX = /#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi;
const FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi;
const NAMED_IN_CSS =
  /(?:^|[;{\s])(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|fill|stroke|outline-color|accent-color|caret-color)\s*:\s*(?:white|black|red|green|blue|gray|grey|yellow|orange|purple|violet|pink)\b/gim;

function findRawColors(text: string): string[] {
  return text.split('\n').flatMap((line, i) =>
    [HEX, FUNCTION, NAMED_IN_CSS].flatMap((re) => {
      re.lastIndex = 0;
      return [...line.matchAll(re)].map((m) => `${String(i + 1)} ${m[0].trim()}`);
    }),
  );
}

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = new Set(['styles/tokens.css']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.(css|tsx?)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
  });
}

describe('no raw colors outside tokens.css', () => {
  it('finds hex, color functions and named colors', () => {
    const sample = [
      '.a { color: #fff; }',
      '.b { background: rgb(0 0 0); }',
      '.c { border-color: red; }',
      '.ok { color: var(--text-primary); }',
      '<a href="#main">skip</a>',
    ].join('\n');
    expect(findRawColors(sample).map((f) => f.split(' ')[0])).toEqual(['1', '2', '3']);
  });

  it('the source tree uses tokens only', () => {
    const offenders = sourceFiles(SRC)
      .map((f) => relative(SRC, f).split('\\').join('/'))
      .filter((f) => !ALLOWED.has(f))
      .flatMap((f) => findRawColors(readFileSync(join(SRC, f), 'utf8')).map((c) => `${f}:${c}`));
    expect(offenders).toEqual([]);
  });
});
