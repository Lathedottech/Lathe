import { REPAIR_DENIED_WRITE_GLOBS } from '@lathe/shared-contracts';

/** Translates a glob (`**`, `*`, literal text) to an anchored, case-insensitive regex (dot matches newlines). */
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
  return new RegExp(`^${re}$`, 'is');
}
export const UNPARSEABLE_PATH = '<unparseable path>';
const DENIED = REPAIR_DENIED_WRITE_GLOBS.map(globToRegExp);

/** Normalizes a repo path: backslashes to `/`, collapses `//`, drops `.`, resolves `..`. Null when it escapes the root or holds control characters. */
function normalizePath(path: string): string | null {
  if (/[\n\r\0]/.test(path)) return null;
  const out: string[] = [];
  for (const seg of path.replaceAll('\\', '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (out.pop() === undefined) return null;
    } else out.push(seg);
  }
  return out.join('/');
}

/** Fail closed: unnormalizable paths count as denied. */
export function isRepairDeniedPath(path: string): boolean {
  const n = normalizePath(path);
  if (n === null || path === UNPARSEABLE_PATH) return true;
  return DENIED.some((r) => r.test(n));
}

const ESCAPES: Readonly<Record<string, number>> = {
  a: 7,
  b: 8,
  f: 12,
  n: 10,
  r: 13,
  t: 9,
  v: 11,
  '"': 34,
  '\\': 92,
};

/** Reads a git C-style quoted string starting at `s[start] === '"'`. Returns the value and the index after the closing quote, or null. */
function readQuoted(s: string, start: number): { value: string; end: number } | null {
  const bytes: number[] = [];
  let i = start + 1;
  while (i < s.length) {
    const c = s.charAt(i);
    if (c === '"') return { value: Buffer.from(bytes).toString('utf8'), end: i + 1 };
    if (c === '\\') {
      const oct = /^[0-7]{3}/.exec(s.slice(i + 1, i + 4));
      if (oct !== null) {
        bytes.push(parseInt(oct[0], 8) & 0xff);
        i += 4;
        continue;
      }
      const code = ESCAPES[s.charAt(i + 1)];
      if (code === undefined) return null;
      bytes.push(code);
      i += 2;
      continue;
    }
    bytes.push(...Buffer.from(c, 'utf8'));
    i += 1;
  }
  return null;
}

/** A path token: quoted (C-style) or bare. Null when malformed. */
function readToken(s: string): string | null {
  if (s.startsWith('"')) {
    const q = readQuoted(s, 0);
    return q !== null && q.end === s.length ? q.value : null;
  }
  return s;
}

function stripPrefix(p: string, prefix: 'a/' | 'b/'): string | null {
  return p.startsWith(prefix) ? p.slice(2) : null;
}

/** Splits the remainder of `diff --git ` into its two path tokens. */
function parseGitHeader(rest: string): string[] | null {
  let first: string;
  let second: string;
  if (rest.startsWith('"')) {
    const q = readQuoted(rest, 0);
    if (q === null || rest.charAt(q.end) !== ' ') return null;
    first = q.value;
    const t = readToken(rest.slice(q.end + 1));
    if (t === null) return null;
    second = t;
  } else {
    const m = /^(a\/.+?) ("b\/.*"|b\/.*)$/.exec(rest);
    if (m?.[1] === undefined || m[2] === undefined) return null;
    first = m[1];
    const t = readToken(m[2]);
    if (t === null) return null;
    second = t;
  }
  const a = stripPrefix(first, 'a/');
  const b = stripPrefix(second, 'b/');
  return a === null || b === null ? null : [a, b];
}

function parseMarker(rest: string, prefix: 'a/' | 'b/'): string[] | null {
  const raw = rest.startsWith('"') ? rest : (rest.split('\t')[0] ?? rest);
  if (raw === '/dev/null') return [];
  const t = readToken(raw);
  const p = t === null ? null : stripPrefix(t, prefix);
  return p === null ? null : [p];
}

function parsePlain(rest: string): string[] | null {
  const t = readToken(rest);
  return t === null ? null : [t];
}

/**
 * Every path a unified diff names (`diff --git`, `---`/`+++`, `rename`/`copy` lines, quoted or not), plus the declared
 * file list. A header that cannot be parsed yields UNPARSEABLE_PATH, which is always denied (fail closed).
 */
export function touchedPaths(diff: string, files: readonly string[]): string[] {
  const out = new Set<string>(files);
  const add = (r: string[] | null): void => {
    if (r === null) out.add(UNPARSEABLE_PATH);
    else for (const p of r) out.add(p);
  };
  let inHeader = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      inHeader = true;
      add(parseGitHeader(line.slice(11).replace(/\r$/, '')));
    } else if (line.startsWith('@@')) inHeader = false;
    else if (inHeader) {
      const l = line.replace(/\r$/, '');
      if (l.startsWith('--- ')) add(parseMarker(l.slice(4), 'a/'));
      else if (l.startsWith('+++ ')) add(parseMarker(l.slice(4), 'b/'));
      else if (l.startsWith('rename from ')) add(parsePlain(l.slice(12)));
      else if (l.startsWith('rename to ')) add(parsePlain(l.slice(10)));
      else if (l.startsWith('copy from ')) add(parsePlain(l.slice(10)));
      else if (l.startsWith('copy to ')) add(parsePlain(l.slice(8)));
    }
  }
  return [...out];
}
