import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/**
 * Harness and policy hashes, computed by the Engine from the base commit's tree.
 *
 * Method: the same algorithm `lathe-verify` uses (`packages/verification-harness/src/hash.ts`,
 * contract C3), re-implemented here because the Engine never imports harness code.
 * - `hashTree(dir)`: sha256 over lines `<file sha256>  <path>\n`, sorted by `/`-separated
 *   relative path, skipping `node_modules` and `.git`, not following symlinks.
 * - `harnessSha256`: sha256 over lines `<hash>  <name>\n` of `src`, `bin`, `package.json`
 *   (file sha256) and `shared-contracts/src`, in that order.
 * - `policySha256`: `hashTree(packages/verification-harness/policies)`.
 * The input is a directory exported from the trusted base commit (`git archive`) before the
 * agent patch is applied or any container starts. If the algorithms ever diverge, the verify
 * step sees a different hash in the report and ends the run with `verification_error`.
 */
const SKIP = new Set(['node_modules', '.git']);

export const sha256 = (data: string | Uint8Array): string =>
  createHash('sha256').update(data).digest('hex');

async function listFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

export async function hashTree(root: string): Promise<string> {
  const files = await listFiles(root);
  const rows = await Promise.all(
    files.map(async (f) => ({
      path: relative(root, f).split(sep).join('/'),
      hash: sha256(await readFile(f)),
    })),
  );
  rows.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return sha256(rows.map((r) => `${r.hash}  ${r.path}\n`).join(''));
}

export const HARNESS_DIR = 'packages/verification-harness';
export const CONTRACTS_SRC_DIR = 'packages/shared-contracts/src';

/** Hashes of the harness and the policy files in `tree`, a checkout of the base commit. */
export async function trustedHashes(
  tree: string,
): Promise<{ harnessSha256: string; policySha256: string }> {
  const harness = join(tree, ...HARNESS_DIR.split('/'));
  const parts: [string, string][] = [
    ['src', await hashTree(join(harness, 'src'))],
    ['bin', await hashTree(join(harness, 'bin'))],
    ['package.json', sha256(await readFile(join(harness, 'package.json')))],
    ['shared-contracts/src', await hashTree(join(tree, ...CONTRACTS_SRC_DIR.split('/')))],
  ];
  return {
    harnessSha256: sha256(parts.map(([name, hash]) => `${hash}  ${name}\n`).join('')),
    policySha256: await hashTree(join(harness, 'policies')),
  };
}
