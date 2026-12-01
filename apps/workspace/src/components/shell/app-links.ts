/**
 * The two generated apps are separate deployments with their own sessions. The
 * Workspace only links to them. Addresses come from `NEXT_PUBLIC_*` variables
 * and only an http(s) URL is accepted; anything else falls back to the local default.
 */
export interface AppLink {
  readonly id: 'support-desk' | 'team-operations';
  readonly name: string;
  readonly description: string;
  readonly url: string;
}

export const DEFAULT_SUPPORT_DESK_URL = 'http://localhost:3001';
export const DEFAULT_TEAM_OPERATIONS_URL = 'http://localhost:3002';

export function safeAppUrl(value: string | undefined, fallback: string): string {
  if (value === undefined || value === '') return fallback;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : fallback;
  } catch {
    return fallback;
  }
}

export function appLinks(
  env: {
    readonly supportDesk?: string | undefined;
    readonly teamOperations?: string | undefined;
  } = {
    // Read on the server at request time (the shell is a Server Component).
    supportDesk: process.env['NEXT_PUBLIC_SUPPORT_DESK_URL'],
    teamOperations: process.env['NEXT_PUBLIC_TEAM_OPERATIONS_URL'],
  },
): readonly AppLink[] {
  return [
    {
      id: 'support-desk',
      name: 'Support Desk',
      description: 'Tickets, SLAs and customer requests for support teams.',
      url: safeAppUrl(env.supportDesk, DEFAULT_SUPPORT_DESK_URL),
    },
    {
      id: 'team-operations',
      name: 'Team Operations',
      description: 'Teams, projects and tasks for operations work.',
      url: safeAppUrl(env.teamOperations, DEFAULT_TEAM_OPERATIONS_URL),
    },
  ];
}
