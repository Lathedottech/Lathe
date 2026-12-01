import type { Spec } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';
import {
  decisionAvailability,
  planNeedsReapproval,
  runnableSpecs,
  shortHash,
} from './project-view';

const APPROVER = ['specs.approve', 'plans.approve'];

describe('decisionAvailability', () => {
  it('offers a decision on a proposed plan to a role with plans.approve', () => {
    expect(decisionAvailability('plan', 'proposed', APPROVER)).toEqual({
      enabled: true,
      reason: null,
    });
  });

  it('offers a decision on a submitted specification to a role with specs.approve', () => {
    expect(decisionAvailability('spec', 'submitted', APPROVER).enabled).toBe(true);
  });

  it('disables the decision, with a reason, without the permission', () => {
    for (const kind of ['spec', 'plan'] as const) {
      const open = kind === 'spec' ? 'submitted' : 'proposed';
      const r = decisionAvailability(kind, open, ['specs.read', 'plans.read', 'runs.create']);
      expect(r.enabled, kind).toBe(false);
      expect(r.reason, kind).toMatch(/cannot approve/);
    }
  });

  it('does not let one permission stand in for the other', () => {
    expect(decisionAvailability('plan', 'proposed', ['specs.approve']).enabled).toBe(false);
    expect(decisionAvailability('spec', 'submitted', ['plans.approve']).enabled).toBe(false);
  });

  it('reports the missing permission before the state', () => {
    expect(decisionAvailability('plan', 'approved', []).reason).toMatch(/cannot approve/);
  });

  it.each(['approved', 'rejected', 'superseded'])('disables a %s plan', (status) => {
    const r = decisionAvailability('plan', status, APPROVER);
    expect(r.enabled).toBe(false);
    expect(r.reason).toContain(status);
  });

  it.each(['draft', 'approved', 'superseded'])('disables a %s specification', (status) => {
    expect(decisionAvailability('spec', status, APPROVER).enabled).toBe(false);
  });

  it('disables the plan decision once its specification was replaced', () => {
    const r = decisionAvailability('plan', 'proposed', APPROVER, { specSuperseded: true });
    expect(r.enabled).toBe(false);
    expect(r.reason).toMatch(/specification was edited/);
  });
});

describe('planNeedsReapproval', () => {
  it('is true when the specification or the plan was replaced', () => {
    expect(planNeedsReapproval({ status: 'approved' }, { status: 'superseded' })).toBe(true);
    expect(planNeedsReapproval({ status: 'superseded' }, { status: 'approved' })).toBe(true);
  });

  it('is false for a current plan on a current specification', () => {
    expect(planNeedsReapproval({ status: 'proposed' }, { status: 'approved' })).toBe(false);
    expect(planNeedsReapproval({ status: 'approved' }, { status: 'approved' })).toBe(false);
  });
});

describe('runnableSpecs', () => {
  const spec = (id: string, status: Spec['status']) => ({ id, status }) as unknown as Spec;

  it('keeps only approved specifications', () => {
    const all = [
      spec('a', 'draft'),
      spec('b', 'submitted'),
      spec('c', 'approved'),
      spec('d', 'superseded'),
    ];
    expect(runnableSpecs(all).map((s) => s.id)).toEqual(['c']);
  });
});

describe('shortHash', () => {
  it('keeps the first 12 characters', () => {
    expect(shortHash('0123456789abcdef'.repeat(4))).toBe('0123456789ab');
  });
});
