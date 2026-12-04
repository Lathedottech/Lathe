import { posix } from 'node:path';
import { RepoRelativePath, type Finding } from '@lathe/shared-contracts';

/** Upper bound of per-error findings one typecheck run produces. */
export const MAX_TSC_FINDINGS = 50;

const TSC_ERROR = /^\s*(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/;

/** Repo-relative path of a tsc-reported file, or null when it is absolute, escapes the app, or is invalid. */
function repoPath(reported: string, appRelDir: string): string | null {
  const raw = reported.replaceAll('\\', '/');
  if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return null;
  const rel = posix.normalize(raw.replace(/^(?:\.\/)+/, ''));
  if (rel === '.' || rel === '..' || rel.startsWith('../') || rel.startsWith('/')) return null;
  const joined = posix.join(appRelDir, rel);
  return RepoRelativePath.safeParse(joined).success ? joined : null;
}

/**
 * One finding per `file(line,col): error TSnnnn: text` line of tsc output.
 * Paths are made repo-relative with `appRelDir` (for example `apps/support-desk`).
 * Lines whose path is absolute, leaves the app directory or is not a valid C3 path
 * are skipped. One finding per path and line. At most MAX_TSC_FINDINGS.
 */
export function parseTscErrors(output: string, appRelDir: string): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const text of output.split('\n')) {
    if (findings.length >= MAX_TSC_FINDINGS) break;
    const m = TSC_ERROR.exec(text.replace(/\r$/, ''));
    if (m === null) continue;
    const [, file = '', lineStr = '', col = '', code = '', msg = ''] = m;
    const line = Number(lineStr);
    if (!Number.isSafeInteger(line) || line < 1) continue;
    const path = repoPath(file, appRelDir);
    if (path === null) continue;
    const key = `${path}:${line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push({
      ruleId: `static.typecheck.${code.toLowerCase()}`,
      severity: 'high',
      path,
      line,
      message: `${code} at line ${line}, column ${col}: ${msg}`.slice(0, 2_000),
    });
  }
  return findings;
}
