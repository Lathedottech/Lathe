import { isWithinPath } from '../domain/spec.js';

/**
 * Cumulative-patch content check (P5-02).
 *
 * Approach: no base file contents are needed. Both patches are diffs against the
 * same base commit, so each file section of the previous cumulative patch is
 * compared with the same file section of the new one:
 *  - file not listed in the new task's plan paths: the section must be
 *    byte-identical (the task may not alter it at all);
 *  - file listed: each run of consecutive added lines of the previous
 *    section must reappear as a contiguous run in the new section's added lines,
 *    runs in the same order (a multiset would let repeated blank or brace lines
 *    hide a dropped block).
 * A file missing from the new patch is a violation in both cases.
 * Limit: a listed task that rewrites a previous added line differently is
 * reported as a violation (fail closed).
 */
export interface ContentViolation {
  readonly path: string;
  readonly rule: 'dropped_file' | 'changed_unlisted_file' | 'dropped_added_lines';
}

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

/** Violations where `next` does not preserve `previous`. Null when a diff cannot be read. */
export function checkCumulativeContent(
  previousDiff: string,
  nextDiff: string,
  taskPaths: readonly string[],
): readonly ContentViolation[] | null {
  const prev = splitSections(previousDiff);
  const next = splitSections(nextDiff);
  if (prev === null || next === null) return null;
  const violations: ContentViolation[] = [];
  for (const [path, before] of prev) {
    const after = next.get(path);
    if (!after) {
      violations.push({ path, rule: 'dropped_file' });
      continue;
    }
    const listed = taskPaths.some((t) => isWithinPath(path, t));
    if (!listed) {
      if (after.raw !== before.raw) violations.push({ path, rule: 'changed_unlisted_file' });
      continue;
    }
    let cursor = 0;
    for (const run of before.runs) {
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

/**
 * Lines of a file the failing gates point at: 'whole' when a gate names the
 * file without a line, otherwise the reported line numbers (new-file numbering,
 * since the verifier ran on the patched tree).
 */
export type FailureLocations = ReadonlyMap<string, 'whole' | readonly number[]>;

/** Folder form of a failure path: trailing '/' stripped; null under 3 segments or with '', '.', '..' segments. */
function folderOf(path: string): string | null {
  const p = path.replace(/\/+$/, '');
  const segs = p.split('/');
  if (segs.length < 3 || segs.some((s) => s === '' || s === '.' || s === '..')) return null;
  return p;
}

function isUnderFolder(file: string, folder: string): boolean {
  return file.startsWith(folder + '/');
}

/**
 * Repair-patch content check (P5-04). Same as checkCumulativeContent with no
 * listed paths, except for files the failure names (exact normalized path):
 *  - named with line numbers: earlier hunks whose new-file range does NOT contain
 *    a reported line must survive (ordered contiguous runs, as in checkCumulativeContent); overlapping hunks may
 *    change;
 *  - named without a line: the whole file is treated as named, so its earlier
 *    hunks may change (the gate gave no finer location);
 *  - every other file: section byte-identical.
 *  - folder path (a 'whole' key that is not a file of the previous diff, has at
 *    least 3 segments and is a segment-wise prefix of an earlier file): every file
 *    under it is treated as named without a line.
 * A file missing from the new patch is allowed only if all its earlier hunks are exempt.
 */
export function checkRepairContent(
  previousDiff: string,
  nextDiff: string,
  failures: FailureLocations,
): readonly ContentViolation[] | null {
  const prev = splitSections(previousDiff);
  const next = splitSections(nextDiff);
  if (prev === null || next === null) return null;
  const violations: ContentViolation[] = [];
  const folders: string[] = [];
  for (const [k, v] of failures) {
    if (v !== 'whole' || prev.has(k)) continue;
    const f = folderOf(k);
    if (f !== null && [...prev.keys()].some((p) => isUnderFolder(p, f))) folders.push(f);
  }
  for (const [path, before] of prev) {
    const after = next.get(path);
    const named: 'whole' | readonly number[] | undefined =
      failures.get(path) ?? (folders.some((f) => isUnderFolder(path, f)) ? 'whole' : undefined);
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
