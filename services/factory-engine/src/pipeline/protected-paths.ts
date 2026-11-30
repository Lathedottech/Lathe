import { isWithinPath } from '../domain/spec.js';

/** Single protected-path list for build, repair and delivery. Lower-case, repo-relative. */
export const PROTECTED_PATHS = [
  '.github',
  '.kiro',
  'packages/verification-harness',
  'packages/shared-contracts',
] as const;
/** Names protected at any depth (git metadata). */
export const PROTECTED_NAMES: ReadonlySet<string> = new Set([
  '.git',
  '.gitattributes',
  '.gitmodules',
]);

export type DeliverableRule = 'protected' | 'outside_target' | 'invalid_path';

export class DeliverablePathError extends Error {
  constructor(
    readonly path: string,
    readonly rule: DeliverableRule,
  ) {
    super(`Path is not deliverable: ${rule}`);
    this.name = 'DeliverablePathError';
  }
}

export function isProtectedPath(path: string): boolean {
  const lower = path.toLowerCase();
  if (PROTECTED_PATHS.some((p) => isWithinPath(lower, p))) return true;
  return lower
    .split('/')
    .some((s) => PROTECTED_NAMES.has(s.replace(/[. ]+$/, '')) || /^git~\d+$/.test(s));
}

function isMalformedPath(path: string): boolean {
  return (
    path.length === 0 ||
    path.startsWith('/') ||
    /[\\\0:]/.test(path) ||
    path.split('/').some((s) => s === '' || s === '.' || s === '..')
  );
}

/** Returns the violated rule, or null when the path may be delivered. */
export function deliverablePathViolation(
  path: string,
  targetPaths: readonly string[],
): DeliverableRule | null {
  if (isMalformedPath(path)) return 'invalid_path';
  if (isProtectedPath(path)) return 'protected';
  if (!targetPaths.some((t) => isWithinPath(path, t))) return 'outside_target';
  return null;
}

/** Throws `DeliverablePathError` unless the path is inside targetPaths and not protected. */
export function assertDeliverablePath(path: string, targetPaths: readonly string[]): void {
  const rule = deliverablePathViolation(path, targetPaths);
  if (rule !== null) throw new DeliverablePathError(path, rule);
}
