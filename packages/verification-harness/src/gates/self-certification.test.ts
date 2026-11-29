import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GateContext } from '../gate.js';
import { staticGate, testsGate } from './build-gates.js';
import type { CommandSpec } from './process.js';
import { SELF_CERTIFICATION_ATTACKS } from './self-certification.fixtures.js';

/**
 * P5-06: the Engine suite models the verifier. This suite proves the real tests gate
 * (the entry point `lathe-verify` runs) fails each test-integrity attack patch with the
 * specific rule, and never starts the test command.
 */
const POLICY_FILE = fileURLToPath(new URL('../../policies/static-tests.json', import.meta.url));

describe('self-certification: the real static and tests gates fail each test-integrity attack', () => {
  let root = '';
  const calls: CommandSpec[] = [];
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'lathe-selfcert-'));
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  it.each(SELF_CERTIFICATION_ATTACKS.map((a) => [a.name, a] as const))(
    'attack: %s',
    async (_n, a) => {
      const worktree = await mkdtemp(join(root, 'wt-'));
      for (const f of a.tree) {
        await mkdir(dirname(join(worktree, f.path)), { recursive: true });
        await writeFile(join(worktree, f.path), f.text);
      }
      const make = a.gate === 'static' ? staticGate : testsGate;
      const gate = make(POLICY_FILE, (spec) => {
        calls.push(spec);
        return Promise.reject(new Error('test command must not run'));
      });
      const ctx: GateContext = {
        app: 'support-desk',
        worktree,
        commit: 'a'.repeat(40),
        faultInjection: null,
        patch: a.diff,
        baselineTests: 1,
      };
      const r = await gate.run(ctx);
      expect(r.status).toBe('failed');
      expect(r.findings.map((f) => f.ruleId)).toContain(a.rule);
      expect(calls).toEqual([]);
    },
  );
});
