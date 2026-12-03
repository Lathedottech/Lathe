import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VERIFY_REPORT_STDOUT_PREFIX, VerificationReport } from '@lathe/shared-contracts';
import { main } from './cli.js';
import { runCommand } from './gates/process.js';
import { COMMIT, fakeClock, gatesWith, outcome } from './test-helpers.js';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lathe-cli-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});
const quiet = { stderr: () => undefined, stdout: () => undefined, now: fakeClock() };
const args = (report: string, extra: string[] = []) => [
  'support-desk',
  '--worktree',
  '/workspace/app',
  '--commit',
  COMMIT,
  '--report',
  report,
  ...extra,
];
const readReport = async (path: string) =>
  VerificationReport.parse(JSON.parse(await readFile(path, 'utf8')));
const exists = async (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

describe('lathe-verify', () => {
  it('never passes with the default gates while they are not implemented', async () => {
    const path = join(dir, 'default.json');
    expect(await main(args(path), quiet)).toBe(2);
    const r = await readReport(path);
    expect(r.overall).toBe('error');
    // tenant-isolation, rbac, properties and security are deferred by policies/deferred-gates.json.
    expect(r.gates.map((g) => g.status)).toEqual([
      'error',
      'not_run',
      'not_run',
      'deferred',
      'deferred',
      'deferred',
      'deferred',
    ]);
    expect(r.harnessSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('exits 0 when every gate passes and 1 when one fails', async () => {
    expect(await main(args(join(dir, 'pass.json')), { ...quiet, gates: gatesWith() })).toBe(0);
    const failing = gatesWith({ tests: () => Promise.resolve(outcome('failed')) });
    expect(await main(args(join(dir, 'fail.json')), { ...quiet, gates: failing })).toBe(1);
    expect((await readReport(join(dir, 'fail.json'))).overall).toBe('failed');
  });

  it('labels an injected fault', async () => {
    const path = join(dir, 'fault.json');
    await main(args(path, ['--fault', 'drop-tenant-filter']), { ...quiet, gates: gatesWith() });
    expect((await readReport(path)).faultInjection).toEqual({
      name: 'drop-tenant-filter',
      label: 'injected by Lathe',
    });
  });

  it.each([
    ['missing commit', ['support-desk', '--worktree', '/workspace/app', '--report', 'R']],
    [
      'short commit',
      ['support-desk', '--worktree', '/workspace/app', '--commit', '132716f', '--report', 'R'],
    ],
    ['unknown flag', [...args('R'), '--skip-gates', 'all']],
    ['unknown fault', [...args('R'), '--fault', 'disable-rls']],
    ['two apps', ['a', ...args('R')]],
    [
      'relative worktree',
      ['support-desk', '--worktree', 'app', '--commit', COMMIT, '--report', 'R'],
    ],
  ])('rejects %s with exit 2 and writes no report', async (_name, argv) => {
    const path = join(dir, `bad-${_name.replaceAll(' ', '-')}.json`);
    const fixed = argv.map((a) => (a === 'R' ? path : a));
    expect(await main(fixed, quiet)).toBe(2);
    expect(await exists(path)).toBe(false);
  });
});

describe('lathe-verify stdout report (C3 v1.3)', () => {
  const capture = async (extra: Parameters<typeof main>[1], name: string) => {
    const lines: string[] = [];
    const path = join(dir, name);
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    let code: number;
    try {
      code = await main(args(path), {
        stderr: () => undefined,
        now: fakeClock(),
        stdout: (l) => lines.push(l),
        ...extra,
      });
      const leaked = spy.mock.calls.map((c) => String(c[0]));
      return { code, lines, path, leaked };
    } finally {
      spy.mockRestore();
    }
  };
  it('prints exactly one prefixed line that parses and equals the file', async () => {
    const { code, lines, path } = await capture({ gates: gatesWith() }, 'out-pass.json');
    expect(code).toBe(0);
    expect(lines).toHaveLength(1);
    const line = lines[0] ?? '';
    expect(line.startsWith(VERIFY_REPORT_STDOUT_PREFIX)).toBe(true);
    const json = line.slice(VERIFY_REPORT_STDOUT_PREFIX.length);
    expect(json).not.toContain('\n');
    expect(VerificationReport.parse(JSON.parse(json)).overall).toBe('passed');
    expect(`${json}\n`).toBe(await readFile(path, 'utf8'));
  });
  it('still prints a valid report line on exit 2', async () => {
    const { code, lines } = await capture({}, 'out-error.json');
    expect(code).toBe(2);
    expect(lines).toHaveLength(1);
    const json = (lines[0] ?? '').slice(VERIFY_REPORT_STDOUT_PREFIX.length);
    expect(VerificationReport.parse(JSON.parse(json)).overall).toBe('error');
  });
  it('does not forward a gate child process stdout', async () => {
    const noisy = gatesWith({
      tests: async () => {
        const r = await runCommand({
          cmd: 'node',
          args: [
            '-e',
            'process.stdout.write(String.fromCharCode(67,72,73,76,68,45,78,79,73,83,69))',
          ],
          cwd: dir,
          timeoutMs: 30_000,
        });
        return outcome(r.output.includes('CHILD-NOISE') ? 'passed' : 'failed');
      },
    });
    const { code, lines, leaked } = await capture({ gates: noisy }, 'out-noisy.json');
    expect(code).toBe(0);
    expect(lines).toHaveLength(1);
    expect(lines.join('')).not.toContain('CHILD-NOISE');
    expect(leaked.join('')).not.toContain('CHILD-NOISE');
  });
});
