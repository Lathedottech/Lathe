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

interface Section {
  readonly raw: string;
  readonly added: string[];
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
    let inHunk = false;
    const runs: string[][] = [];
    let run: string[] | undefined;
    for (const l of current.lines) {
      if (l.startsWith('@@ ')) {
        inHunk = true;
        run = undefined;
      } else if (inHunk && l.startsWith('+')) {
        if (!run) {
          run = [];
          runs.push(run);
        }
        run.push(l.slice(1));
      } else run = undefined;
    }
    const added = runs.flat();
    out.set(current.path, { raw: current.lines.join('\n'), added, runs });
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
