import { Finding } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';
import { MAX_TSC_FINDINGS, parseTscErrors } from './tsc-findings.js';

const APP = 'apps/support-desk';

const OUTPUT = [
  '> support-desk@0.0.0 typecheck',
  "src/kb/index.ts(42,27): error TS18046: 'result' is of type 'unknown'.",
  'src\\kb\\schema.ts(7,3): error TS2322: Type string is not assignable to type number.\r',
  '  ./src/kb/other.ts(9,1): error TS2304: Cannot find name x.',
  'Found 3 errors in 3 files.',
].join('\n');

describe('parseTscErrors', () => {
  it('turns error lines into located C3 findings under the app directory', () => {
    const found = parseTscErrors(OUTPUT, APP);
    expect(found).toHaveLength(3);
    expect(found.map((f) => [f.path, f.line])).toEqual([
      ['apps/support-desk/src/kb/index.ts', 42],
      ['apps/support-desk/src/kb/schema.ts', 7],
      ['apps/support-desk/src/kb/other.ts', 9],
    ]);
    for (const f of found) expect(Finding.safeParse(f).success).toBe(true);
    expect(found[0]).toEqual({
      ruleId: 'static.typecheck.ts18046',
      severity: 'high',
      path: 'apps/support-desk/src/kb/index.ts',
      line: 42,
      message: "TS18046 at line 42, column 27: 'result' is of type 'unknown'.",
    });
    expect(found[1]?.message).toBe(
      'TS2322 at line 7, column 3: Type string is not assignable to type number.',
    );
  });

  it('skips paths that are absolute or leave the app directory', () => {
    const out = [
      '../../etc/x.ts(1,1): error TS1: x',
      'src/../../x.ts(1,1): error TS1: x',
      '/etc/passwd.ts(1,1): error TS1: x',
      'C:\\x\\y.ts(1,1): error TS1: x',
    ].join('\n');
    expect(parseTscErrors(out, APP)).toEqual([]);
  });

  it('keeps one finding per path and line', () => {
    const out = [
      'src/a.ts(3,1): error TS1: first',
      'src/a.ts(3,9): error TS2: second',
      'src/a.ts(4,1): error TS2: third',
    ].join('\n');
    expect(parseTscErrors(out, APP).map((f) => f.line)).toEqual([3, 4]);
  });

  it('caps the number of findings', () => {
    const out = Array.from({ length: 80 }, (_, i) => `src/a.ts(${i + 1},1): error TS1: x`).join(
      '\n',
    );
    expect(parseTscErrors(out, APP)).toHaveLength(MAX_TSC_FINDINGS);
  });

  it('returns nothing for output without error lines', () => {
    expect(parseTscErrors('all good\nsrc/a.ts(1,1): warning TS1: x', APP)).toEqual([]);
  });
});
