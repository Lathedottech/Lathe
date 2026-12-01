import { createHash } from 'node:crypto';
import { EvidenceEntry, Patch, VerificationReport, GATE_ORDER } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';
import {
  checkEvidenceChain,
  checkPatchHash,
  checkReportHash,
  inRunOrder,
  recomputeResultHash,
  safeHttpsUrl,
} from './evidence-view';

const RUN = '11111111-1111-4111-8111-111111111111';
const OTHER = '99999999-9999-4999-8999-999999999999';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const AT = '2026-12-01T10:00:00.000Z';

/** FIXTURE: an honest evidence chain of `n` entries, parsed with the real C4 schema. */
function chain(n: number, runId = RUN): EvidenceEntry[] {
  const out: EvidenceEntry[] = [];
  for (let seq = 0; seq < n; seq++) {
    out.push(
      EvidenceEntry.parse({
        runId,
        seq,
        kind: 'state_change',
        sha256: sha(`entry-${String(seq)}`),
        prevSha256: seq === 0 ? null : sha(`entry-${String(seq - 1)}`),
        at: AT,
        summary: `entry ${String(seq)}`,
      }),
    );
  }
  return out;
}

const COMMIT = 'a'.repeat(40);
const H = 'b'.repeat(64);
const P = 'c'.repeat(64);

/** FIXTURE: a report with a correct `resultHash`, built from the C3 preimage written out by hand. */
function report(statuses: Record<string, string> = {}): VerificationReport {
  let stopped = false;
  const gates = GATE_ORDER.map((gate) => {
    const wanted = statuses[gate] ?? (stopped ? 'not_run' : 'passed');
    if (wanted !== 'passed') stopped = true;
    return {
      gate,
      status: wanted,
      durationMs: wanted === 'not_run' ? 0 : 10,
      summary: '',
      findings:
        wanted === 'failed'
          ? [{ ruleId: 'x/y', message: 'broken', severity: 'high' as const }]
          : [],
      artifacts: [],
    };
  });
  const preimage = ['lathe-verify/v1', COMMIT, H, P, ...gates.map((g) => `${g.gate}=${g.status}`)];
  const overall = gates.some((g) => g.status === 'failed') ? 'failed' : 'passed';
  return VerificationReport.parse({
    schemaVersion: 1,
    app: 'support-desk',
    commit: COMMIT,
    harnessSha256: H,
    policySha256: P,
    resultHash: sha(preimage.join('\n') + '\n'),
    startedAt: AT,
    finishedAt: AT,
    overall,
    gates,
    faultInjection: null,
  });
}

describe('checkEvidenceChain', () => {
  it('accepts an unbroken chain and reports its head', () => {
    const entries = chain(5);
    const r = checkEvidenceChain(entries, RUN);
    expect(r).toEqual({ ok: true, checked: 5, problems: [], head: entries[4]?.sha256 });
  });

  it('accepts an empty list as an empty chain', () => {
    expect(checkEvidenceChain([], RUN)).toEqual({ ok: true, checked: 0, problems: [], head: null });
  });

  it('does not depend on the order the entries arrive in', () => {
    expect(checkEvidenceChain([...chain(6)].reverse(), RUN).ok).toBe(true);
  });

  it('flags an entry whose link was edited', () => {
    const entries = chain(5).map((e) =>
      e.seq === 3 ? { ...e, prevSha256: sha('something else') } : e,
    );
    const r = checkEvidenceChain(entries, RUN);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => [p.code, p.seq])).toEqual([['link_broken', 3]]);
  });

  it('flags an entry whose own hash was edited, at the next entry', () => {
    const entries = chain(5).map((e) => (e.seq === 2 ? { ...e, sha256: sha('forged') } : e));
    const r = checkEvidenceChain(entries, RUN);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => [p.code, p.seq])).toEqual([['link_broken', 3]]);
  });

  it('KNOWN LIMIT: cannot see an edit to the last entry itself, only to entries something links to', () => {
    // C4 carries no entry content, so a UI cannot recompute an entry's hash. Nothing links to the
    // last entry, so changing its own hash leaves a consistent chain. Only the Engine can catch
    // this, and the screen says so. This test records the limit so it is never over-claimed.
    const entries = chain(4).map((e) => (e.seq === 3 ? { ...e, sha256: sha('forged') } : e));
    expect(checkEvidenceChain(entries, RUN).ok).toBe(true);
  });

  it('flags a removed entry in the middle', () => {
    const entries = chain(6).filter((e) => e.seq !== 3);
    const r = checkEvidenceChain(entries, RUN);
    expect(r.ok).toBe(false);
    expect(r.problems.some((p) => p.code === 'seq_missing' && p.seq === 4)).toBe(true);
    expect(r.problems.some((p) => p.code === 'link_broken' && p.seq === 4)).toBe(true);
  });

  it('flags a chain that does not start at entry 0', () => {
    const r = checkEvidenceChain(chain(4).slice(1), RUN);
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatchObject({ code: 'seq_missing', seq: 1 });
  });

  it('flags a repeated entry', () => {
    const entries = chain(3);
    const r = checkEvidenceChain([...entries, entries[1] as EvidenceEntry], RUN);
    expect(r.ok).toBe(false);
    expect(r.problems.some((p) => p.code === 'seq_repeated')).toBe(true);
  });

  it('flags an entry that belongs to another run', () => {
    const entries = chain(3).map((e) => (e.seq === 1 ? { ...e, runId: OTHER as never } : e));
    const r = checkEvidenceChain(entries, RUN);
    expect(r.problems).toContainEqual(expect.objectContaining({ code: 'wrong_run', seq: 1 }));
  });

  it('flags a first entry that names a predecessor', () => {
    const entries = chain(2).map((e) => (e.seq === 0 ? { ...e, prevSha256: sha('x') } : e));
    expect(checkEvidenceChain(entries, RUN).problems[0]?.code).toBe('first_has_previous');
  });
});

describe('result hash of a report', () => {
  it('recomputes the C3 preimage and accepts an honest report', async () => {
    const r = report();
    const check = await checkReportHash(r);
    expect(check.ok).toBe(true);
    expect(check.computed).toBe(r.resultHash);
  });

  it('is the documented preimage: the exact known answer of the harness test', async () => {
    // The preimage and its hash as written in packages/verification-harness/src/hash.test.ts.
    const commit = '1'.repeat(40);
    const h = 'f'.repeat(64);
    const expected = sha(
      `lathe-verify/v1\n${commit}\n${h}\n${h}\nprotected-paths=passed\nstatic=failed\n`,
    );
    const got = await recomputeResultHash({
      commit,
      harnessSha256: h,
      policySha256: h,
      gates: [
        { gate: 'protected-paths', status: 'passed' },
        { gate: 'static', status: 'failed' },
      ] as never,
    });
    expect(got).toBe(expected);
  });

  it('flags a report whose gate status was changed after the hash was made', async () => {
    const honest = report({ 'tenant-isolation': 'failed' });
    const tampered: VerificationReport = {
      ...honest,
      overall: 'passed',
      gates: honest.gates.map((g) =>
        g.gate === 'tenant-isolation' ? { ...g, status: 'passed' as const, findings: [] } : g,
      ),
    };
    const check = await checkReportHash(tampered);
    expect(check.ok).toBe(false);
    expect(check.computed).not.toBe(check.claimed);
  });

  it('flags a report moved to another commit, harness or policy', async () => {
    const r = report();
    expect((await checkReportHash({ ...r, commit: 'd'.repeat(40) })).ok).toBe(false);
    expect((await checkReportHash({ ...r, harnessSha256: 'd'.repeat(64) })).ok).toBe(false);
    expect((await checkReportHash({ ...r, policySha256: 'd'.repeat(64) })).ok).toBe(false);
  });
});

describe('patch hash', () => {
  const patch = (diff: string, hash = sha(diff)): Patch =>
    Patch.parse({ baseCommit: COMMIT, diff, files: ['apps/a.ts'], sha256: hash });

  it('accepts a patch whose hash is the hash of its diff', async () => {
    expect((await checkPatchHash(patch('diff --git a/a b/a\n+x\n'))).ok).toBe(true);
  });

  it('flags a diff that changed after its hash was made', async () => {
    const honest = patch('diff --git a/a b/a\n+x\n');
    const check = await checkPatchHash({ ...honest, diff: honest.diff + '+y\n' });
    expect(check.ok).toBe(false);
  });

  it('hashes the diff as UTF-8 text', async () => {
    expect((await checkPatchHash(patch('+café ✓\n'))).ok).toBe(true);
  });
});

describe('safeHttpsUrl', () => {
  it('keeps an https address', () => {
    expect(safeHttpsUrl('https://github.com/Lathedottech/Lathe/pull/7')).toBe(
      'https://github.com/Lathedottech/Lathe/pull/7',
    );
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://github.com/x',
    'ftp://example.test/x',
    'https://user:pass@example.test/x',
    'not a url',
    '',
  ])('refuses %s', (value) => {
    expect(safeHttpsUrl(value)).toBeNull();
  });

  it('has no link when there is no address', () => {
    expect(safeHttpsUrl(null)).toBeNull();
  });
});

describe('inRunOrder', () => {
  it('puts reports in the order they ran, whatever order the Engine sent', () => {
    const a = {
      ...report(),
      startedAt: '2026-12-01T10:00:00.000Z',
      finishedAt: '2026-12-01T10:00:05.000Z',
    };
    const b = {
      ...report(),
      startedAt: '2026-12-01T10:01:00.000Z',
      finishedAt: '2026-12-01T10:01:05.000Z',
    };
    expect(inRunOrder([b, a])).toEqual([a, b]);
  });
});
