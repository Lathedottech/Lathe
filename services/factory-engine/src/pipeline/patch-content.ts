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

interface Section {
  readonly raw: string;
  readonly added: string[];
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
    const added: string[] = [];
    for (const l of current.lines) {
      if (l.startsWith('@@ ')) inHunk = true;
      else if (inHunk && l.startsWith('+')) added.push(l.slice(1));
    }
    out.set(current.path, { raw: current.lines.join('\n'), added });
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
