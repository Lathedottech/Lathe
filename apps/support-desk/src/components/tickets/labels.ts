import type { Sla, TargetStatus } from '../../sla';
import type { TicketPriority, TicketStatus } from '../../server/schema';
import type { Tone } from '../ui';

/**
 * Words and tones for ticket states (task P6-05). Pure, so every page shows the same
 * label for the same state, and the mapping is unit-tested.
 */
export const STATUS_LABEL: Readonly<Record<TicketStatus, { text: string; tone: Tone }>> = {
  open: { text: 'Open', tone: 'info' },
  pending: { text: 'Pending', tone: 'warning' },
  resolved: { text: 'Resolved', tone: 'success' },
  closed: { text: 'Closed', tone: 'neutral' },
};

export const PRIORITY_LABEL: Readonly<Record<TicketPriority, { text: string; tone: Tone }>> = {
  urgent: { text: 'Urgent', tone: 'danger' },
  high: { text: 'High', tone: 'warning' },
  normal: { text: 'Normal', tone: 'neutral' },
  low: { text: 'Low', tone: 'neutral' },
};

export const SLA_LABEL: Readonly<Record<TargetStatus, { text: string; tone: Tone }>> = {
  on_track: { text: 'On track', tone: 'success' },
  at_risk: { text: 'At risk', tone: 'warning' },
  breached: { text: 'Breached', tone: 'danger' },
  met: { text: 'Met', tone: 'success' },
  missed: { text: 'Missed', tone: 'danger' },
};

const OPEN_TARGET = new Set<TargetStatus>(['on_track', 'at_risk', 'breached']);

/**
 * The due time a person should act on next: first response while it is still open,
 * otherwise resolution while that is open. `null` once both targets are done.
 */
export function nextDue(sla: Sla): string | null {
  if (OPEN_TARGET.has(sla.firstResponse)) return sla.firstResponseDueAt;
  if (OPEN_TARGET.has(sla.resolution)) return sla.resolutionDueAt;
  return null;
}

/** "Nov 28, 14:05" in the server's locale settings, the same everywhere in the app. */
export function shortTime(iso: string): string {
  return new Date(iso).toLocaleString('en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
