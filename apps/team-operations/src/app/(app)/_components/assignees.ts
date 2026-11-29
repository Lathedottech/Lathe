import type { ActionResult } from '@lathe/application-foundation';
import type { Member } from '../../../server/members';

/**
 * Membership id to display name, for task cards. `null` when the viewer may not read
 * members (a guest): cards then show no assignee at all, never an id.
 */
export function assigneeNames(
  members: ActionResult<readonly Member[]> | null,
): ReadonlyMap<string, string> | null {
  if (members === null || !members.ok) return null;
  return new Map(members.value.map((m) => [m.membershipId, m.name === '' ? m.email : m.name]));
}
