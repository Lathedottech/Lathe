import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GATE_ORDER } from '@lathe/shared-contracts';
import { z } from 'zod';

/**
 * Gates the MVP does not run in live verification (ADR 0008). The file lives in the trusted
 * harness policy directory, so it comes from the base commit and is part of the policy hash.
 * An agent patch cannot add a gate here: the protected-paths gate rejects any change under
 * packages/verification-harness/. A deferred gate is reported as `not_run` and never as passed.
 */
export const DeferredGatesPolicy = z.strictObject({
  version: z.literal(1),
  adr: z.string().min(1),
  deferred: z.partialRecord(z.enum(GATE_ORDER), z.string().min(10).max(300)),
});

/** Never deferrable: without them nothing about the patch is checked. */
const ALWAYS_REQUIRED = new Set(['protected-paths', 'static', 'tests']);

export async function loadDeferredGates(policyDir: string): Promise<Record<string, string>> {
  const file = join(policyDir, 'deferred-gates.json');
  if (!existsSync(file)) return {};
  const policy = DeferredGatesPolicy.parse(JSON.parse(await readFile(file, 'utf8')));
  for (const id of Object.keys(policy.deferred))
    if (ALWAYS_REQUIRED.has(id)) throw new Error(`gate ${id} cannot be deferred`);
  return policy.deferred;
}
