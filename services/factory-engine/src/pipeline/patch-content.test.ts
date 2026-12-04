import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  checkCumulativeContent,
  checkRepairContent,
  type ContentViolation,
  type FailureLocations,
} from './patch-content.js';

// ---- Reference implementation: verbatim copy of the ORIGINAL (pre-fix) checkRepairContent
// and the private helpers it needs. Do not edit; it is the preservation oracle.
interface Hunk {
  /** Line range in the new file (inclusive), from the +c,d part of the header. */
  readonly start: number;
  readonly end: number;
  readonly added: string[];
  /** Runs of consecutive added lines inside this hunk. */
  readonly runs: string[][];
}
interface Section {
  readonly raw: string;
  readonly added: string[];
  readonly hunks: Hunk[];
  readonly runs: string[][];
}

function sectionPath(header: string): string | null {
  const m = /^diff --git (?:"(?:[^"\\]|\\.)*"|\S+) ("(?:[^"\\]|\\.)*"|\S+)$/.exec(header);
  const token = m?.[1];
  if (token === undefined) return null;
  const raw = token.startsWith('"') ? token.slice(1, -1) : token;
  return raw.startsWith('b/') ? raw.slice(2) : null;
}

function splitSections(diff: string): Map<string, Section> | null {
  const out = new Map<string, Section>();
  if (diff.length === 0) return out;
  const lines = diff.split('\n');
  let current: { path: string; lines: string[] } | undefined;
  const flush = (): void => {
    if (!current) return;
    if (current.lines[current.lines.length - 1] === '') current.lines.pop();
    let hunk: Hunk | undefined;
    let run: string[] | undefined;
    const hunks: Hunk[] = [];
    const runs: string[][] = [];
    let sectionRun: string[] | undefined;
    for (const l of current.lines) {
      if (l.startsWith('@@ ')) {
        const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
        const start = Number(m?.[1] ?? 0);
        const count = m?.[2] === undefined ? 1 : Number(m[2]);
        hunk = { start, end: start + Math.max(count, 1) - 1, added: [], runs: [] };
        hunks.push(hunk);
        run = undefined;
        sectionRun = undefined;
      } else if (hunk && l.startsWith('+')) {
        if (!run) {
          run = [];
          hunk.runs.push(run);
        }
        if (!sectionRun) {
          sectionRun = [];
          runs.push(sectionRun);
        }
        run.push(l.slice(1));
        sectionRun.push(l.slice(1));
        hunk.added.push(l.slice(1));
      } else {
        run = undefined;
        sectionRun = undefined;
      }
    }
    const added = runs.flat();
    out.set(current.path, { raw: current.lines.join('\n'), added, hunks, runs });
  };
  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      flush();
      const path = sectionPath(line);
      if (path === null) return null;
      current = { path, lines: [line] };
    } else if (current) current.lines.push(line);
    else if (line !== '') return null;
  }
  flush();
  return out;
}

function findRun(hay: readonly string[], run: readonly string[], from: number): number {
  for (let i = from; i + run.length <= hay.length; i++) {
    if (run.every((l, j) => hay[i + j] === l)) return i;
  }
  return -1;
}

function referenceCheckRepairContent(
  previousDiff: string,
  nextDiff: string,
  failures: FailureLocations,
): readonly ContentViolation[] | null {
  const prev = splitSections(previousDiff);
  const next = splitSections(nextDiff);
  if (prev === null || next === null) return null;
  const violations: ContentViolation[] = [];
  for (const [path, before] of prev) {
    const after = next.get(path);
    const named = failures.get(path);
    if (named === undefined) {
      if (!after) violations.push({ path, rule: 'dropped_file' });
      else if (after.raw !== before.raw) violations.push({ path, rule: 'changed_unlisted_file' });
      continue;
    }
    const required =
      named === 'whole'
        ? []
        : before.hunks
            .filter((h) => !named.some((n) => n >= h.start && n <= h.end))
            .flatMap((h) => h.runs);
    if (!after) {
      if (required.length > 0) violations.push({ path, rule: 'dropped_file' });
      continue;
    }
    let cursor = 0;
    for (const run of required) {
      const at = findRun(after.added, run, cursor);
      if (at < 0) {
        violations.push({ path, rule: 'dropped_added_lines' });
        break;
      }
      cursor = at + run.length;
    }
  }
  return violations;
}

// ---- end reference implementation

const FILE = 'apps/support-desk/src/kb/index.ts';

function diff(path: string, added: string): string {
  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    'index 0000000..1111111',
    '--- /dev/null',
    `+++ b/${path}`,
    '@@ -0,0 +1,2 @@',
    '+export const a = 1;',
    `+${added}`,
    '',
  ].join('\n');
}

describe('checkRepairContent folder finding path', () => {
  // Bug condition exploration (Property 1). Expected to FAIL on unfixed code.
  it('accepts a repair changing a file under a folder named whole', () => {
    const prev = diff(FILE, 'export const b = 2;');
    const next = diff(FILE, 'export const b = 3;');
    const folderMap: FailureLocations = new Map([['apps/support-desk/src/kb', 'whole']]);
    expect(checkRepairContent(prev, next, folderMap)).toEqual([]);
  });
});

// ---- Preservation (Property 2). Must PASS on unfixed and fixed code.
interface HunkSpec {
  readonly start: number;
  readonly lines: readonly string[];
}
function multiDiff(files: ReadonlyMap<string, readonly HunkSpec[]>): string {
  const out: string[] = [];
  for (const [path, hunks] of files) {
    out.push(`diff --git a/${path} b/${path}`, 'index 1111111..2222222 100644');
    out.push(`--- a/${path}`, `+++ b/${path}`);
    for (const h of hunks) {
      out.push(`@@ -${h.start},0 +${h.start},${h.lines.length} @@`);
      for (const l of h.lines) out.push(`+${l}`);
    }
  }
  out.push('');
  return out.join('\n');
}

const FILE_POOL = [
  'apps/support-desk/src/kb/index.ts',
  'apps/support-desk/src/kb2/index.ts',
  'apps/support-desk/src/index.ts',
  'apps/team-operations/src/kb/index.ts',
  'apps/support-desk/src/kb/deep/more.ts',
] as const;
const EXTRA_KEYS = [
  'apps/support-desk/src/kb/other.ts',
  'apps/support-desk/src/nothing.ts',
  'apps/other-app/src/x.ts',
  'apps/support-desk/src/kb2',
] as const;

const lineArb = fc.constantFrom('a', 'b', 'c', '}', '');
const hunksArb: fc.Arbitrary<readonly HunkSpec[]> = fc
  .array(fc.array(lineArb, { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 3 })
  .map((groups) => groups.map((lines, i) => ({ start: i * 10 + 1, lines })));
const filesArb = fc
  .uniqueArray(fc.constantFrom(...FILE_POOL), { minLength: 1, maxLength: 4 })
  .chain((paths) =>
    fc
      .tuple(...paths.map(() => fc.tuple(hunksArb, hunksArb, fc.boolean())))
      .map((specs) => ({ paths, specs })),
  );
const locArb: fc.Arbitrary<'whole' | readonly number[]> = fc.oneof(
  fc.constant('whole' as const),
  fc.array(fc.integer({ min: 1, max: 35 }), { maxLength: 3 }),
);
function isAncestor(key: string, file: string): boolean {
  return file.startsWith(`${key}/`);
}

describe('checkRepairContent preservation (no folder key)', () => {
  it('matches the original implementation when no map key is a folder of a changed file', () => {
    fc.assert(
      fc.property(
        filesArb,
        fc.array(fc.tuple(fc.constantFrom(...FILE_POOL, ...EXTRA_KEYS), locArb), { maxLength: 4 }),
        fc.boolean(),
        ({ paths, specs }, entries, unparseable) => {
          const prevFiles = new Map<string, readonly HunkSpec[]>();
          const nextFiles = new Map<string, readonly HunkSpec[]>();
          paths.forEach((path, i) => {
            const [a, b, keep] = specs[i] as [readonly HunkSpec[], readonly HunkSpec[], boolean];
            prevFiles.set(path, a);
            if (keep) nextFiles.set(path, b);
          });
          const map: FailureLocations = new Map(
            entries.filter(([k]) => !paths.some((f) => isAncestor(k, f))),
          );
          const prev = multiDiff(prevFiles);
          const next = unparseable ? 'garbage\nnot a diff' : multiDiff(nextFiles);
          const got = checkRepairContent(prev, next, map);
          expect(got).toEqual(referenceCheckRepairContent(prev, next, map));
          if (unparseable) expect(got).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('never names a sibling folder sharing a string prefix (kb2 vs kb)', () => {
    fc.assert(
      fc.property(fc.constantFrom('whole' as const, [1] as readonly number[]), (loc) => {
        const f = 'apps/support-desk/src/kb2/index.ts';
        const prev = diff(f, 'export const b = 2;');
        const next = diff(f, 'export const b = 3;');
        const map: FailureLocations = new Map([['apps/support-desk/src/kb', loc]]);
        expect(checkRepairContent(prev, next, map)).toEqual([
          { path: f, rule: 'changed_unlisted_file' },
        ]);
      }),
      { numRuns: 100 },
    );
  });

  it('keys apps, apps/support-desk, empty, ./.. segments name nothing', () => {
    const keyArb = fc.constantFrom(
      'apps',
      'apps/support-desk',
      '',
      '.',
      '..',
      './apps/support-desk/src/kb',
      'apps/support-desk/src/kb/..',
      'apps//support-desk/src/kb',
      'apps/support-desk/src/./kb',
      '../apps/support-desk/src/kb',
    );
    fc.assert(
      fc.property(keyArb, locArb, (key, loc) => {
        const prev = diff(FILE, 'export const b = 2;');
        const next = diff(FILE, 'export const b = 3;');
        const map: FailureLocations = new Map([[key, loc]]);
        expect(checkRepairContent(prev, next, map)).toEqual([
          { path: FILE, rule: 'changed_unlisted_file' },
        ]);
      }),
      { numRuns: 100 },
    );
  });

  it('exact-file line rule keeps protecting hunks without a reported line', () => {
    const prev = multiDiff(
      new Map([
        [
          FILE,
          [
            { start: 1, lines: ['a'] },
            { start: 20, lines: ['b'] },
          ],
        ],
      ]),
    );
    const keepsAll = multiDiff(
      new Map([
        [
          FILE,
          [
            { start: 1, lines: ['a'] },
            { start: 20, lines: ['c'] },
          ],
        ],
      ]),
    );
    const dropsFirst = multiDiff(new Map([[FILE, [{ start: 20, lines: ['b'] }]]]));
    const map: FailureLocations = new Map([[FILE, [20]]]);
    expect(checkRepairContent(prev, keepsAll, map)).toEqual([]);
    expect(checkRepairContent(prev, dropsFirst, map)).toEqual([
      { path: FILE, rule: 'dropped_added_lines' },
    ]);
  });

  it('exact-file whole allows change; a folder key with a line list names nothing', () => {
    const prev = diff(FILE, 'export const b = 2;');
    const next = diff(FILE, 'export const b = 3;');
    expect(checkRepairContent(prev, next, new Map([[FILE, 'whole']]))).toEqual([]);
    const lineFolder: FailureLocations = new Map([['apps/support-desk/src/kb', [2]]]);
    expect(checkRepairContent(prev, next, lineFolder)).toEqual([
      { path: FILE, rule: 'changed_unlisted_file' },
    ]);
  });

  it('empty map, file one level up, other app, unparseable diff', () => {
    const prev = diff(FILE, 'export const b = 2;');
    const next = diff(FILE, 'export const b = 3;');
    expect(checkRepairContent(prev, next, new Map())).toEqual([
      { path: FILE, rule: 'changed_unlisted_file' },
    ]);
    const up = 'apps/support-desk/src/index.ts';
    const upPrev = diff(up, 'x');
    const upNext = diff(up, 'y');
    expect(
      checkRepairContent(upPrev, upNext, new Map([['apps/support-desk/src/kb', 'whole']])),
    ).toEqual([{ path: up, rule: 'changed_unlisted_file' }]);
    const other = 'apps/team-operations/src/kb/index.ts';
    expect(
      checkRepairContent(
        diff(other, 'x'),
        diff(other, 'y'),
        new Map([['apps/support-desk/src/kb', 'whole']]),
      ),
    ).toEqual([{ path: other, rule: 'changed_unlisted_file' }]);
    expect(checkRepairContent('nonsense', next, new Map())).toBeNull();
    expect(checkRepairContent(prev, 'nonsense', new Map())).toBeNull();
  });
});

describe('checkCumulativeContent preservation', () => {
  it('results unchanged', () => {
    const prev = diff(FILE, 'export const b = 2;');
    const same = diff(FILE, 'export const b = 2;');
    const changed = diff(FILE, 'export const b = 3;');
    expect(checkCumulativeContent(prev, same, [])).toEqual([]);
    expect(checkCumulativeContent(prev, changed, [])).toEqual([
      { path: FILE, rule: 'changed_unlisted_file' },
    ]);
    expect(checkCumulativeContent(prev, changed, ['apps/support-desk/src/kb'])).toEqual([
      { path: FILE, rule: 'dropped_added_lines' },
    ]);
    expect(checkCumulativeContent(prev, '', [])).toEqual([{ path: FILE, rule: 'dropped_file' }]);
    expect(checkCumulativeContent('bad', prev, [])).toBeNull();
  });
});
