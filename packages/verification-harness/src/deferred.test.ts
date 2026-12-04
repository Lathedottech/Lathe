import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { GATE_ORDER, VerificationReport, type GateResult } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';
import { loadDeferredGates } from './deferred.js';
import { runRegression } from './gates/regression.js';

const POLICY_DIR = resolve(import.meta.dirname, '..', 'policies');

async function dirWith(policy: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'lathe-deferred-'));
  await writeFile(join(dir, 'deferred-gates.json'), JSON.stringify(policy), 'utf8');
  return dir;
}

describe('deferred gates policy (ADR 0008)', () => {
  it('the shipped policy defers exactly the four gates without a live runner', async () => {
    expect(Object.keys(await loadDeferredGates(POLICY_DIR)).sort()).toEqual([
      'properties',
      'rbac',
      'security',
      'tenant-isolation',
    ]);
  });
  it.each(['protected-paths', 'static', 'tests'])('refuses to defer %s', async (gate) => {
    const dir = await dirWith({ version: 1, adr: 'x', deferred: { [gate]: 'not wanted today' } });
    await expect(loadDeferredGates(dir)).rejects.toThrow(/cannot be deferred/);
  });
  it('refuses an unknown gate or a malformed file', async () => {
    await expect(
      loadDeferredGates(
        await dirWith({ version: 1, adr: 'x', deferred: { lint: 'nope nope nope' } }),
      ),
    ).rejects.toThrow();
    await expect(loadDeferredGates(await dirWith({ version: 2 }))).rejects.toThrow();
  });
  it('without a policy file nothing is deferred', async () => {
    expect(await loadDeferredGates(await mkdtemp(join(tmpdir(), 'lathe-none-')))).toEqual({});
  });
});

const sha = 'a'.repeat(64);
const report = (gates: Partial<GateResult>[], overall: 'passed' | 'failed' | 'error') => ({
  schemaVersion: 1,
  app: 'support-desk',
  commit: 'b'.repeat(40),
  harnessSha256: sha,
  policySha256: sha,
  resultHash: sha,
  startedAt: '2026-12-03T00:00:00.000Z',
  finishedAt: '2026-12-03T00:00:01.000Z',
  overall,
  faultInjection: null,
  gates: GATE_ORDER.map((gate, i) => ({
    gate,
    status: 'passed',
    durationMs: 1,
    summary: 'ok',
    findings: [],
    artifacts: [],
    ...gates[i],
  })),
});
const deferred = {
  status: 'deferred',
  durationMs: 0,
  summary: 'Deferred: needs the app launcher',
} as const;

describe('C3 v1.4 deferred status', () => {
  it('a report with deferred gates after passing gates is passed', () => {
    expect(
      VerificationReport.safeParse(
        report([{}, {}, {}, deferred, deferred, deferred, deferred], 'passed'),
      ).success,
    ).toBe(true);
  });
  it('a deferred gate never makes a failed run pass', () => {
    const failed: Partial<GateResult> = {
      status: 'failed',
      findings: [{ ruleId: 'tests.regression', message: 'x', severity: 'critical' }],
    };
    const notRun = { status: 'not_run', durationMs: 0 } as const;
    expect(
      VerificationReport.safeParse(
        report([{}, {}, failed, deferred, notRun, deferred, deferred], 'passed'),
      ).success,
    ).toBe(false);
    expect(
      VerificationReport.safeParse(
        report([{}, {}, failed, deferred, notRun, deferred, deferred], 'failed'),
      ).success,
    ).toBe(true);
  });
  it('a deferred gate needs the Deferred: summary, no findings and no duration', () => {
    for (const bad of [
      { ...deferred, summary: 'skipped' },
      { ...deferred, durationMs: 5 },
      { ...deferred, findings: [{ ruleId: 'x', message: 'x', severity: 'info' }] },
    ])
      expect(
        VerificationReport.safeParse(report([{}, {}, {}, bad as Partial<GateResult>], 'passed'))
          .success,
      ).toBe(false);
  });
});

describe('regression step', () => {
  it('is an error, never a pass, without a database', async () => {
    const r = await runRegression(
      { name: 'KB Tenant-Scope Regression', when: 'src/kb', args: ['exec', 'vitest'], minTests: 1 },
      'support-desk',
      tmpdir(),
      1000,
      () => Promise.reject(new Error('must not run')),
      tmpdir(),
      undefined,
    );
    expect(r.error).toMatch(/no database/);
  });
});
