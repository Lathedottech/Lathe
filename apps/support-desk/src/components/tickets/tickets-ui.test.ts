import { describe, expect, it } from 'vitest';
import type { Sla } from '../../sla';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '../../server/schema';
import { isCurrent } from '../shell/nav-links';
import { filterHref, filterInput, filterTabs, parseTicketFilter } from './filters';
import { PRIORITY_LABEL, SLA_LABEL, STATUS_LABEL, nextDue } from './labels';

const sla = (over: Partial<Sla>): Sla =>
  ({
    firstResponse: 'on_track',
    resolution: 'on_track',
    overall: 'on_track',
    firstResponseDueAt: '2030-01-01T10:00:00.000Z',
    resolutionDueAt: '2030-01-03T10:00:00.000Z',
    ...over,
  }) as Sla;

describe('ticket labels', () => {
  it('has a label for every status, priority and SLA state', () => {
    for (const s of TICKET_STATUSES) expect(STATUS_LABEL[s].text).not.toBe('');
    for (const p of TICKET_PRIORITIES) expect(PRIORITY_LABEL[p].text).not.toBe('');
    for (const s of ['met', 'missed', 'breached', 'at_risk', 'on_track'] as const)
      expect(SLA_LABEL[s].text).not.toBe('');
  });

  it('shows failing SLA states as danger and never as success', () => {
    expect(SLA_LABEL.breached.tone).toBe('danger');
    expect(SLA_LABEL.missed.tone).toBe('danger');
    expect(SLA_LABEL.at_risk.tone).toBe('warning');
  });

  it('next due is the first response while it is open, then the resolution, then none', () => {
    expect(nextDue(sla({}))).toBe('2030-01-01T10:00:00.000Z');
    expect(nextDue(sla({ firstResponse: 'met' }))).toBe('2030-01-03T10:00:00.000Z');
    expect(nextDue(sla({ firstResponse: 'missed', resolution: 'breached' }))).toBe(
      '2030-01-03T10:00:00.000Z',
    );
    expect(nextDue(sla({ firstResponse: 'met', resolution: 'met' }))).toBeNull();
  });
});

describe('ticket filters', () => {
  it('reads one status filter and ignores unknown values', () => {
    expect(parseTicketFilter({ status: 'pending' }, false)).toEqual({
      key: 'pending',
      status: 'pending',
    });
    expect(parseTicketFilter({ status: 'deleted' }, true)).toEqual({ key: 'all' });
    expect(parseTicketFilter({ sla: 'late' }, true)).toEqual({ key: 'all' });
  });

  it('gives staff the work queues and never gives them to a requester', () => {
    expect(parseTicketFilter({ assignee: 'me' }, true)).toEqual({ key: 'mine' });
    expect(parseTicketFilter({ sla: 'breached' }, true)).toEqual({ key: 'breached' });
    expect(parseTicketFilter({ assignee: 'me' }, false)).toEqual({ key: 'all' });
    expect(parseTicketFilter({ sla: 'at_risk' }, false)).toEqual({ key: 'all' });
    expect(filterTabs(false).map((t) => t.key)).toEqual([
      'all',
      'open',
      'pending',
      'resolved',
      'closed',
    ]);
    expect(filterTabs(true).map((t) => t.key)).toContain('breached');
  });

  it('builds the action input and a URL that parses back to the same filter', () => {
    for (const tab of filterTabs(true)) {
      const url = new URL(tab.href, 'http://x');
      const parsed = parseTicketFilter(Object.fromEntries(url.searchParams), true);
      expect(parsed.key).toBe(tab.key);
    }
    expect(filterInput({ key: 'mine' })).toEqual({ assignee: 'me' });
    expect(filterHref({ key: 'all' }, 'abc')).toBe('/tickets?cursor=abc');
    expect(filterHref({ key: 'open', status: 'open' }, 'a b')).toBe(
      '/tickets?status=open&cursor=a+b',
    );
  });
});

describe('sidebar current section', () => {
  it('marks a section for its page and pages below it, not for look-alike paths', () => {
    expect(isCurrent('/tickets', '/tickets')).toBe(true);
    expect(isCurrent('/tickets', '/tickets/123')).toBe(true);
    expect(isCurrent('/tickets', '/tickets-archive')).toBe(false);
    expect(isCurrent('/overview', '/tickets')).toBe(false);
  });
});
