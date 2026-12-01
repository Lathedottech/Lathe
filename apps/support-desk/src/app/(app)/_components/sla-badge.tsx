import { shortTime } from '../../../components/tickets/labels';
import type { Sla, TargetStatus } from '../../../sla';
import styles from './sla-badge.module.css';

const LABEL: Record<TargetStatus, string> = {
  met: 'met',
  on_track: 'on track',
  at_risk: 'at risk',
  missed: 'missed',
  breached: 'breached',
};

/** Both SLA targets with their due times, for the ticket page. */
export function SlaDetail({ sla }: { sla: Sla }) {
  return (
    <dl className={styles.detail}>
      <dt>First response</dt>
      <dd className={styles[sla.firstResponse]}>
        {LABEL[sla.firstResponse]} · due {shortTime(sla.firstResponseDueAt)}
      </dd>
      <dt>Resolution</dt>
      <dd className={styles[sla.resolution]}>
        {LABEL[sla.resolution]} · due {shortTime(sla.resolutionDueAt)}
      </dd>
    </dl>
  );
}
