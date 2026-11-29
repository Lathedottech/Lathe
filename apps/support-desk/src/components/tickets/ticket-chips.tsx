import type { Sla } from '../../sla';
import type { TicketPriority, TicketStatus } from '../../server/schema';
import { Chip } from '../ui';
import { PRIORITY_LABEL, SLA_LABEL, STATUS_LABEL, nextDue, shortTime } from './labels';

export function StatusChip({ status }: { readonly status: TicketStatus }) {
  const l = STATUS_LABEL[status];
  return <Chip tone={l.tone}>{l.text}</Chip>;
}

export function PriorityChip({ priority }: { readonly priority: TicketPriority }) {
  const l = PRIORITY_LABEL[priority];
  return <Chip tone={l.tone}>{l.text}</Chip>;
}

/** Overall SLA state, plus the next due time while a target is still open. */
export function SlaChip({ sla }: { readonly sla: Sla }) {
  const l = SLA_LABEL[sla.overall];
  const due = nextDue(sla);
  return (
    <Chip tone={l.tone} title={due === null ? undefined : new Date(due).toISOString()}>
      SLA {l.text.toLowerCase()}
      {due !== null && <> · due {shortTime(due)}</>}
    </Chip>
  );
}
