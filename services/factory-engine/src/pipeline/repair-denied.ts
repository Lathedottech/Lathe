import { REPAIR_DENIED_WRITE_GLOBS } from '@lathe/shared-contracts';

/** Translates a glob (`**`, `*`, literal text) to an anchored, case-insensitive regex. */
function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob.charAt(i);
    if (c === '*' && glob.charAt(i + 1) === '*') {
      if (glob.charAt(i + 2) === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
}

const DENIED = REPAIR_DENIED_WRITE_GLOBS.map(globToRegExp);

export function isRepairDeniedPath(path: string): boolean {
  return DENIED.some((r) => r.test(path));
}

/** Every path a unified diff names (`diff --git a/X b/Y`), plus the declared file list. */
export function touchedPaths(diff: string, files: readonly string[]): string[] {
  const out = new Set<string>(files);
  for (const m of diff.matchAll(/^diff --git a\/(.+?) b\/(.+)$/gm)) {
    if (m[1] !== undefined) out.add(m[1]);
    if (m[2] !== undefined) out.add(m[2]);
  }
  return [...out];
}
