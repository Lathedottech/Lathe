import type { Plan, Spec } from '@lathe/shared-contracts';

/**
 * View rules of the project workspace (P9-04). Pure functions, no I/O.
 *
 * Everything here only decides what the UI offers. It is a hint for the user:
 * the Engine checks the permission, the state, the content hash and separation of
 * duties on every request, and its answer is always shown as is.
 */

export type DecisionKind = 'spec' | 'plan';

const APPROVE_PERMISSION = { spec: 'specs.approve', plan: 'plans.approve' } as const;
const NOUN = { spec: 'specification', plan: 'plan' } as const;

export interface DecisionAvailability {
  readonly enabled: boolean;
  /** Why the buttons are disabled. `null` when they are enabled. */
  readonly reason: string | null;
}

/**
 * Whether Approve and Reject are offered for a specification or a plan.
 * `status` is the Engine's status of the subject. `specSuperseded` is true when the
 * specification a plan was made from has since been replaced by a newer version.
 */
export function decisionAvailability(
  kind: DecisionKind,
  status: string,
  permissions: readonly string[],
  options: { readonly specSuperseded?: boolean } = {},
): DecisionAvailability {
  const noun = NOUN[kind];
  if (!permissions.includes(APPROVE_PERMISSION[kind]))
    return { enabled: false, reason: `Your role in this organization cannot approve a ${noun}.` };
  if (kind === 'plan' && options.specSuperseded === true)
    return {
      enabled: false,
      reason:
        'The specification was edited after this plan was made. Run the plan step again, then approve the new plan.',
    };
  const open = kind === 'spec' ? 'submitted' : 'proposed';
  if (status !== open)
    return {
      enabled: false,
      reason: `This ${noun} is ${status}. Only a ${open} ${noun} can be decided.`,
    };
  return { enabled: true, reason: null };
}

/** A plan whose approval no longer applies because its specification or the plan itself was replaced. */
export function planNeedsReapproval(
  plan: Pick<Plan, 'status'>,
  spec: Pick<Spec, 'status'>,
): boolean {
  return plan.status === 'superseded' || spec.status === 'superseded';
}

/** Specifications a run can be started from. The Engine accepts only approved ones. */
export function runnableSpecs(specs: readonly Spec[]): readonly Spec[] {
  return specs.filter((s) => s.status === 'approved');
}

/** First 12 hex characters, for tables. The full hash is always shown where a decision is made. */
export function shortHash(sha256: string): string {
  return sha256.slice(0, 12);
}
