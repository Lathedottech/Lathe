import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/ui';
import { orgActions } from '../../server/members';
import { load } from '../../server/page-data';

// Every page below reads the session, so none of them is rendered statically.
export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await load(orgActions.getMe);
  if (!me.ok) redirect('/sign-in');
  const { user, memberships, activeOrgId, permissions } = me.value;
  return (
    <AppShell
      user={user}
      memberships={memberships}
      activeOrgId={activeOrgId}
      permissions={permissions}
    >
      {activeOrgId === null ? (
        <div>
          <h1>Choose an organization</h1>
          <EmptyState
            title={memberships.length === 0 ? 'No organization yet' : 'Pick where to work'}
            description={
              memberships.length === 0
                ? 'You are not a member of any organization yet. Ask an owner for an invitation link.'
                : 'Choose the organization to work in with the selector in the sidebar.'
            }
          />
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
