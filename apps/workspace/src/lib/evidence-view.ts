import {
  type EvidenceEntry,
  type GateId,
  type GateStatus,
  type Patch,
  type VerificationReport,
} from '@lathe/shared-contracts';

/**
 * Checks the verification and delivery screens (P9-06) can make on data the Engine returned.
 * Pure functions plus Web Crypto, no other I/O.
 *
 * What these checks are, and are not: they re-compute what C3 and C2 let anyone re-compute
 * (a report's `resultHash`, a patch's `sha256`) and they check that evidence entries link to each
 * other. They cannot re-compute an evidence entry's own hash, because C4 does not carry the entry's
 * content. The Engine's own chain check is the authority. A UI check only proves that the data it
 * was given is consistent, so it catches a broken or edited response, not a forged consistent one.
 */

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface HashCheck {
  readonly ok: boolean;
  /** The hash the Engine sent. */
  readonly claimed: string;
  /** The hash computed here from the data. */
  readonly computed: string;
}

/** `resultHash` exactly as documented in contract C3: one preimage line per part, ending in a newline. */
export async function recomputeResultHash(
  report: Pick<VerificationReport, 'commit' | 'harnessSha256' | 'policySha256' | 'gates'>,
): Promise<string> {
  const lines = [
    'lathe-verify/v1',
    report.commit,
    report.harnessSha256,
    report.policySha256,
    ...report.gates.map((g: { gate: GateId; status: GateStatus }) => `${g.gate}=${g.status}`),
  ];
  return sha256Hex(lines.join('\n') + '\n');
}

export async function checkReportHash(report: VerificationReport): Promise<HashCheck> {
  const computed = await recomputeResultHash(report);
  return { ok: computed === report.resultHash, claimed: report.resultHash, computed };
}

/** A patch's `sha256` is the sha256 of its `diff` text, which the Engine also checks before it accepts a patch. */
export async function checkPatchHash(patch: Patch): Promise<HashCheck> {
  const computed = await sha256Hex(patch.diff);
  return { ok: computed === patch.sha256, claimed: patch.sha256, computed };
}

export type ChainProblemCode =
  'wrong_run' | 'seq_repeated' | 'seq_missing' | 'link_broken' | 'first_has_previous';

export interface ChainProblem {
  readonly code: ChainProblemCode;
  /** The `seq` of the entry where the problem shows. */
  readonly seq: number;
  readonly message: string;
}

export interface ChainCheck {
  readonly ok: boolean;
  /** Entries examined. */
  readonly checked: number;
  readonly problems: readonly ChainProblem[];
  /** `sha256` of the last entry examined, `null` for an empty chain. */
  readonly head: string | null;
}

/**
 * Checks that the entries form one unbroken chain: they all belong to this run, `seq` runs 0, 1, 2
 * without repeats or holes, the first entry has no predecessor, and every other entry's
 * `prevSha256` is the `sha256` of the entry before it. The input order is not relied on.
 * An empty list is a valid, empty chain.
 */
export function checkEvidenceChain(entries: readonly EvidenceEntry[], runId: string): ChainCheck {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  const problems: ChainProblem[] = [];
  let previous: EvidenceEntry | null = null;

  sorted.forEach((entry, index) => {
    if (entry.runId !== runId)
      problems.push({
        code: 'wrong_run',
        seq: entry.seq,
        message: `Entry ${String(entry.seq)} belongs to another run.`,
      });
    if (previous !== null && entry.seq === previous.seq) {
      problems.push({
        code: 'seq_repeated',
        seq: entry.seq,
        message: `Entry number ${String(entry.seq)} appears more than once.`,
      });
    } else if (entry.seq !== index) {
      problems.push({
        code: 'seq_missing',
        seq: entry.seq,
        message:
          index === 0
            ? `The chain starts at entry ${String(entry.seq)}, not at 0.`
            : `Entries are missing before entry ${String(entry.seq)}.`,
      });
    }
    if (previous === null) {
      if (entry.prevSha256 !== null)
        problems.push({
          code: 'first_has_previous',
          seq: entry.seq,
          message: `Entry ${String(entry.seq)} is first but names a previous entry.`,
        });
    } else if (entry.prevSha256 !== previous.sha256) {
      problems.push({
        code: 'link_broken',
        seq: entry.seq,
        message: `Entry ${String(entry.seq)} does not name the hash of entry ${String(previous.seq)}.`,
      });
    }
    previous = entry;
  });

  return {
    ok: problems.length === 0,
    checked: sorted.length,
    problems,
    head: sorted.at(-1)?.sha256 ?? null,
  };
}

/**
 * The link of a pull request, only when it is a plain `https:` URL. A URL from the Engine is data:
 * `javascript:` and `data:` addresses are valid URLs too, and must never become a link.
 */
export function safeHttpsUrl(value: string | null): string | null {
  if (value === null) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === ''
      ? url.href
      : null;
  } catch {
    return null;
  }
}

/** Reports in the order they were made. The Engine returns an array with no attempt field. */
export function inRunOrder(reports: readonly VerificationReport[]): VerificationReport[] {
  return [...reports].sort(
    (a, b) =>
      Date.parse(a.startedAt) - Date.parse(b.startedAt) ||
      Date.parse(a.finishedAt) - Date.parse(b.finishedAt),
  );
}
