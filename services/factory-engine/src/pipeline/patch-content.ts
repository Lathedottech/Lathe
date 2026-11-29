import { isWithinPath } from '../domain/spec.js';

/**
 * Cumulative-patch content check (P5-02).
 *
 * Approach: no base file contents are needed. Both patches are diffs against the
 * same base commit, so each file section of the previous cumulative patch is
 * compared with the same file section of the new one:
 *  - file not listed in the new task's plan paths: the section must be
 *    byte-identical (the task may not alter it at all);
 *  - file listed: every added line of the previous section must still be an
 *    added line of the new section (multiset), so earlier hunks are not dropped.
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
}
interface Section {
  readonly raw: string;
  readonly added: string[];
  readonly hunks: Hunk[];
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
    const added: string[] = [];
    const hunks: Hunk[] = [];
    for (const l of current.lines) {
      if (l.startsWith('@@ ')) {
        const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
        const start = Number(m?.[1] ?? 0);
        const count = m?.[2] === undefined ? 1 : Number(m[2]);
        hunk = { start, end: start + Math.max(count, 1) - 1, added: [] };
        hunks.push(hunk);
      } else if (hunk && l.startsWith('+')) {
        added.push(l.slice(1));
        hunk.added.push(l.slice(1));
      }
    }
    out.set(current.path, { raw: current.lines.join('\n'), added, hunks });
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
    const remaining = new Map<string, number>();
    for (const l of after.added) remaining.set(l, (remaining.get(l) ?? 0) + 1);
    for (const l of before.added) {
      const n = remaining.get(l) ?? 0;
      if (n === 0) {
        violations.push({ path, rule: 'dropped_added_lines' });
        break;
      }
      remaining.set(l, n - 1);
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

/**
 * Repair-patch content check (P5-04). Same as checkCumulativeContent with no
 * listed paths, except for files the failure names (exact normalized path):
 *  - named with line numbers: earlier hunks whose new-file range does NOT contain
 *    a reported line must survive (added-line multiset); overlapping hunks may
 *    change;
 *  - named without a line: the whole file is treated as named, so its earlier
 *    hunks may change (the gate gave no finer location);
 *  - every other file: section byte-identical.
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
            .flatMap((h) => h.added);
    if (!after) {
      if (required.length > 0) violations.push({ path, rule: 'dropped_file' });
      continue;
    }
    const remaining = new Map<string, number>();
    for (const l of after.added) remaining.set(l, (remaining.get(l) ?? 0) + 1);
    for (const l of required) {
      const n = remaining.get(l) ?? 0;
      if (n === 0) {
        violations.push({ path, rule: 'dropped_added_lines' });
        break;
      }
      remaining.set(l, n - 1);
    }
  }
  return violations;
}
