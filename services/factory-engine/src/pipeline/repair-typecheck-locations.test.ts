import { describe, expect, it } from 'vitest';
import { checkRepairContent } from './patch-content.js';
import { failureLocations, type FailingGate } from './repair.js';

const KB = 'apps/support-desk/src/kb/index.ts';
const SCHEMA = 'apps/support-desk/src/kb/schema.ts';

/** A diff of one file with two added hunks: lines 1-2 and lines 40-42. */
function fileDiff(path: string, first: string, second: string): string {
  return [
    `diff --git a/${path} b/${path}`,
    'index 1111111..2222222 100644',
    `--- a/${path}`,
    `+++ b/${path}`,
    '@@ -0,0 +1,2 @@',
    `+${first}`,
    '+export const a = 1;',
    '@@ -38,0 +40,3 @@',
    '+const x = 1;',
    `+${second}`,
    '+export const z = 3;',
    '',
  ].join('\n');
}

// What the static gate now reports for `src/kb/index.ts(42,27): error TS18046`.
const gates: FailingGate[] = [
  {
    gate: 'static',
    status: 'failed',
    summary: '1 of 3 command(s) failed',
    findings: [
      {
        ruleId: 'static.typecheck.ts18046',
        message: "TS18046 at line 42, column 27: 'result' is of type 'unknown'.",
        path: KB,
        line: 42,
      },
      { ruleId: 'static.typecheck', message: 'typecheck exited with code 2:\n...' },
    ],
  },
];

describe('repair content rule with located typecheck findings', () => {
  const previous =
    fileDiff(KB, 'export const first = 1;', 'const r = JSON.parse(s);') +
    fileDiff(SCHEMA, 'export const s = 1;', 'export const t = 2;');

  it('builds the file to lines map from the finding path and line', () => {
    expect([...failureLocations(gates)]).toEqual([[KB, [42]]]);
  });

  it('allows a change in the hunk that contains the reported line', () => {
    const next =
      fileDiff(KB, 'export const first = 1;', 'const r: unknown = JSON.parse(s);') +
      fileDiff(SCHEMA, 'export const s = 1;', 'export const t = 2;');
    expect(checkRepairContent(previous, next, failureLocations(gates))).toEqual([]);
  });

  it('rejects a change to a hunk of the same file that holds no reported line', () => {
    const next =
      fileDiff(KB, 'export const first = 2;', 'const r = JSON.parse(s);') +
      fileDiff(SCHEMA, 'export const s = 1;', 'export const t = 2;');
    expect(checkRepairContent(previous, next, failureLocations(gates))).toEqual([
      { path: KB, rule: 'dropped_added_lines' },
    ]);
  });

  it('rejects a change to another earlier file', () => {
    const next =
      fileDiff(KB, 'export const first = 1;', 'const r: unknown = JSON.parse(s);') +
      fileDiff(SCHEMA, 'export const s = 1;', 'export const t = 3;');
    expect(checkRepairContent(previous, next, failureLocations(gates))).toEqual([
      { path: SCHEMA, rule: 'changed_unlisted_file' },
    ]);
  });
});
