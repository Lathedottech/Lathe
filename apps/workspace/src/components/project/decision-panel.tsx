'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ROUTES } from '@lathe/shared-contracts';
import type { DecisionAvailability, DecisionKind } from '../../lib/project-view';
import { routePath } from '../../lib/engine';
import { postJson } from '../shell/browser-api';
import { Button } from '../ui';
import styles from './project.module.css';

type Choice = 'approved' | 'rejected';

export interface DecisionPanelProps {
  readonly kind: DecisionKind;
  readonly subjectId: string;
  /** The hash of the content shown on this page. The decision binds to exactly this content. */
  readonly contentSha256: string;
  readonly availability: DecisionAvailability;
}

const STALE =
  'The content changed after this page was loaded, so nothing was recorded. Reload to review the current content.';

function endpoint(kind: DecisionKind, subjectId: string): string {
  return kind === 'spec'
    ? routePath(ROUTES.decideSpec.path, { specId: subjectId })
    : routePath(ROUTES.decidePlan.path, { planId: subjectId });
}

/**
 * Approve and Reject for a specification or plan. The buttons are disabled with a
 * visible reason when the role or the state does not allow a decision. This is a
 * hint: the Engine checks the permission, the state, the hash and separation of
 * duties on every request, and its refusal is shown as is.
 */
export function DecisionPanel({
  kind,
  subjectId,
  contentSha256,
  availability,
}: DecisionPanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState<Choice | null>(null);
  const [recorded, setRecorded] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const off = !availability.enabled || recorded !== null;

  async function decide(decision: Choice) {
    if (off || pending !== null) return;
    setPending(decision);
    setError(null);
    const r = await postJson(endpoint(kind, subjectId), { decision, contentSha256 });
    setPending(null);
    if (r.ok) {
      setRecorded(decision);
      router.refresh();
      return;
    }
    const detail = r.requestId ? ` (request ${r.requestId})` : '';
    setError(r.code === 'stale_approval' ? STALE : `${r.message}${detail}`);
  }

  return (
    <div className={styles.form}>
      <p className={styles.hint}>Your decision applies to the content with this SHA-256 hash:</p>
      <code className={styles.hash} data-testid="decision-hash">
        {contentSha256}
      </code>
      <div className={styles.row}>
        <Button
          variant="primary"
          disabled={off}
          busy={pending === 'approved'}
          onClick={() => void decide('approved')}
        >
          Approve
        </Button>
        <Button
          variant="danger"
          disabled={off}
          busy={pending === 'rejected'}
          onClick={() => void decide('rejected')}
        >
          Reject
        </Button>
      </div>
      {!availability.enabled && availability.reason !== null && (
        <p className={styles.hint}>{availability.reason}</p>
      )}
      {availability.enabled && recorded === null && (
        <p className={styles.hint}>
          The Engine refuses a decision from the person who submitted the specification.
        </p>
      )}
      {recorded !== null && (
        <p role="status" className={styles.ok}>
          {recorded === 'approved' ? 'Approval' : 'Rejection'} recorded.
        </p>
      )}
      {error !== null && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
