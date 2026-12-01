import type { Metadata } from 'next';
import { Page } from '../../../../components/shell';
import { PageHeader } from '../../../../components/ui';
import { orgActions } from '../../../../server/members';
import { load } from '../../../../server/page-data';
import { NewTicketForm } from '../../../_components/forms';
import ui from '../../../_components/ui.module.css';
import { LoadError } from '../../_components/load-error';

export const metadata: Metadata = { title: 'New ticket' };

export default async function NewTicketPage() {
  const me = await load(orgActions.getMe);
  const perms = me.ok ? me.value.permissions : [];
  // A UI check only; the create action checks `tickets.create` again.
  if (!perms.includes('tickets.create')) return <LoadError code="forbidden" />;
  const staff = perms.includes('tickets.read_all');
  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Support Desk', href: '/overview' },
          { label: staff ? 'Tickets' : 'My tickets', href: '/tickets' },
          { label: 'New ticket' },
        ]}
        title="New ticket"
        lede={
          staff
            ? 'Open a ticket for the team. The SLA clock starts when it is created.'
            : 'Tell the support team what you need. You will see every public reply on the ticket.'
        }
      />
      <section className={ui.card} aria-label="New ticket">
        <NewTicketForm canSetPriority={perms.includes('tickets.triage')} />
      </section>
    </Page>
  );
}
