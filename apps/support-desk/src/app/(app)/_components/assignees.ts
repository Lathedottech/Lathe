import type { ActionResult } from '@lathe/application-foundation';
import type { Member } from '../../../server/members';

/**
 * Membership id to display name, for the Assignee column. `null` when the viewer may not
 * read members (a requester): the column is then hidden, never filled with ids.
 */
export function assigneeNames(
  members: ActionResult<readonly Member[]> | null,
): ReadonlyMap<string, string> | null {
  if (members === null || !members.ok) return null;
  return new Map(members.value.map((m) => [m.membershipId, m.name === '' ? m.email : m.name]));
}
