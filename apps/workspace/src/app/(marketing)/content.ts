/**
 * Every claim the landing page makes (task P9-01), with the repository artifact
 * that proves it. The page renders only from this file, so no sentence about Lathe
 * can reach the page without an entry here.
 *
 * Rules (docs/design/landing-claims.md):
 * - `built`: merged on `main` with tests. Evidence is repository paths.
 * - `in-progress`: partly merged, or in an open pull request. Evidence may be a pull request.
 * - `planned`: designed, not built. Evidence is the design document.
 * - No pricing, no invented numbers, no "production ready", no deployment claims.
 *
 * `landing.test.tsx` checks that every evidence path exists and that
 * docs/design/landing-claims.md lists every claim id with the same status.
 */

export const REPO_URL = 'https://github.com/Lathedottech/Lathe';

export type ClaimStatus = 'built' | 'in-progress' | 'planned';

/** Icons drawn by `components/marketing/icons.tsx`. Named here so the copy stays in one file. */
export type IconName =
  | 'file-text'
  | 'code'
  | 'shield-check'
  | 'package'
  | 'ghost'
  | 'target'
  | 'sparkles'
  | 'users'
  | 'briefcase'
  | 'terminal'
  | 'box';

export interface Claim {
  /** Stable id, listed in docs/design/landing-claims.md. */
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly status: ClaimStatus;
  /** Repository paths (relative to the root) or, for `in-progress`, a pull request URL. */
  readonly evidence: readonly string[];
  readonly icon: IconName;
}

export const STATUS_LABEL: Readonly<Record<ClaimStatus, string>> = {
  built: 'Built and tested',
  'in-progress': 'In review',
  planned: 'Planned',
};

/** Repository link for a path, for the "Evidence" links under each claim. */
export function evidenceUrl(evidence: string): string {
  if (evidence.startsWith('https://')) return evidence;
  const isDir = !/\.[a-z0-9]+$/i.test(evidence);
  return `${REPO_URL}/${isDir ? 'tree' : 'blob'}/main/${evidence}`;
}

export const GET_STARTED_URL = '/sign-in';

export const BRAND = {
  name: 'Lathe',
  tagline: 'Mini Software Factory',
} as const;

export const HERO = {
  /** The task's hero line (IMPLEMENTATION_PLAN.md, P9-01), shown as the badge. */
  badge: 'Your Mini Software Factory',
  title: 'Build, verify and deliver applications with AI agents',
  lead: 'Lathe is a software factory built around Kiro. An agent turns a spec into code, Lathe checks it with gates the agent cannot edit, and a person approves a draft pull request.',
  primary: { label: 'Get started', href: GET_STARTED_URL },
  /** Not a link yet: the demo video is published after the demo is recorded (P10-04). */
  secondary: { label: 'Watch demo' },
} as const;

/** The loop, as designed. Plan and build are merged; verify, repair and delivery are in review. */
export const WORKFLOW = {
  id: 'workflow-loop',
  status: 'in-progress' as ClaimStatus,
  /** Used as the section's accessible name only; the page shows no heading for it. */
  title: 'How it works',
  evidence: [
    'services/factory-engine/src/orchestrator/state-machine.ts',
    'services/factory-engine/src/pipeline/plan.ts',
    'services/factory-engine/src/pipeline/build.ts',
    `${REPO_URL}/pull/45`,
  ],
  steps: [
    {
      name: 'Specify',
      icon: 'file-text' as IconName,
      text: 'Write a spec. An agent drafts a plan, and a person approves it.',
    },
    {
      name: 'Build',
      icon: 'code' as IconName,
      text: 'A Kiro agent writes the change inside an isolated container.',
    },
    {
      name: 'Verify',
      icon: 'shield-check' as IconName,
      text: 'A fresh container re-runs gates the agent cannot edit.',
    },
    {
      name: 'Deliver',
      icon: 'package' as IconName,
      text: 'A draft pull request with evidence, for a person to merge.',
    },
  ],
} as const;

/**
 * Two different apps built on the same skeleton (Skeleton Crew). Neither app copies
 * foundation code: both import the public index of packages/application-foundation.
 */
export const SOLUTIONS = {
  title: 'Solutions',
  subtitle: 'Two apps, one skeleton. Each app adds only its domain.',
  apps: [
    {
      id: 'app-support-desk',
      title: 'Support Desk',
      text: 'Tickets with priorities and SLA due times.',
      status: 'built',
      icon: 'briefcase',
      evidence: [
        'apps/support-desk/src/server/app.integration.test.ts',
        'apps/support-desk/src/sla/sla.test.ts',
        'apps/support-desk/src/tenant-contract.ts',
      ],
    },
    {
      id: 'app-team-operations',
      title: 'Team Operations',
      text: 'Teams and the work they track.',
      status: 'built',
      icon: 'users',
      evidence: [
        'apps/team-operations/src/server/app.integration.test.ts',
        'apps/team-operations/src/tenant-contract.ts',
      ],
    },
  ] satisfies readonly Claim[],
  foundation: {
    id: 'platform-foundation',
    status: 'built' as ClaimStatus,
    title: 'Shared foundation',
    evidence: [
      'packages/application-foundation/migrations/0002_tenancy_rls.sql',
      'packages/application-foundation/src/tenancy/tenancy.integration.test.ts',
      'packages/application-foundation/src/authz/authz.integration.test.ts',
      'packages/application-foundation/src/audit/audit.ts',
    ],
    chips: [
      {
        label: 'Sign-in',
        detail: 'sessions and accounts',
        path: 'packages/application-foundation/src/auth',
      },
      {
        label: 'Organizations',
        detail: 'members of each org',
        path: 'packages/application-foundation/src/orgs',
      },
      {
        label: 'Roles and permissions',
        detail: 'deny by default',
        path: 'packages/application-foundation/src/authz',
      },
      {
        label: 'Tenant isolation',
        detail: 'Postgres row-level security',
        path: 'packages/application-foundation/src/tenancy',
      },
      {
        label: 'Audit log',
        detail: 'append-only events',
        path: 'packages/application-foundation/src/audit',
      },
    ],
  },
} as const;
export const KIROWEEN = {
  title: 'Kiroween 2026',
  subtitle: 'Built for the Kiroween 2026 hackathon, Skeleton Crew category.',
  cards: [
    {
      id: 'kiroween-problem',
      title: 'A real problem',
      text: 'Agents can write code, but nothing stops them from grading their own work. In Lathe the gates live where the agent cannot write, and only the Engine records a pass.',
      status: 'built',
      icon: 'target',
      evidence: [
        'packages/verification-harness/src/gates/protected-paths.ts',
        'services/factory-engine/src/pipeline/protected-paths.ts',
      ],
    },
    {
      id: 'kiroween-playful',
      title: 'Playful and easy',
      text: 'Calm screens with one clear next step. A ghost guide that explains each run step, and reacts when a gate catches the injected bug, is planned.',
      status: 'planned',
      icon: 'sparkles',
      evidence: ['docs/handoffs/architect-to-frontend-ui-reference.md'],
    },
    {
      id: 'kiroween-impact',
      title: 'Lasting impact',
      text: 'Open source under the MIT License. The skeleton (sign-in, organizations, roles, tenant isolation and audit) can start any multi-tenant app.',
      status: 'built',
      icon: 'users',
      evidence: [
        'LICENSE',
        'templates/app-starter',
        'packages/application-foundation/src/index.ts',
      ],
    },
  ] satisfies readonly Claim[],
} as const;

export const BUILT_WITH_KIRO = {
  id: 'kiro-dev-time',
  status: 'built' as ClaimStatus,
  title: 'Built with Kiro',
  subtitle:
    'Lathe itself is built by Kiro agents, each limited to the folders it owns. Everything below is in the repository.',
  evidence: ['.kiro/specs', '.kiro/hooks', '.kiro/steering', '.kiro/agents', 'docs/kiro-usage.md'],
  chips: [
    { label: 'Kiro specs', detail: 'architecture and tasks', path: '.kiro/specs' },
    { label: 'Kiro hooks', detail: 'automation and checks', path: '.kiro/hooks' },
    { label: 'Steering docs', detail: 'project context and rules', path: '.kiro/steering' },
    { label: '.kiro directory', detail: 'included in the repository', path: '.kiro' },
  ],
} as const;

/** Logo of Kiro, shown in the Kiroween panel. Served from public/brand. */
export const KIRO_LOGO_SRC = '/brand/kiro-logo.svg';

export const FINAL_CTA = {
  title: 'Follow the build',
  text: 'The code, the decisions and the evidence are in the open.',
  primary: { label: 'Get started', href: GET_STARTED_URL },
  secondary: { label: 'Read the docs', href: `${REPO_URL}/blob/main/README.md` },
} as const;

/** Top navigation. Each target is a section of this page or a file in the repository. */
export const NAV = [
  { href: '#how-it-works', label: 'Product' },
  { href: '#solutions', label: 'Solutions' },
  { href: '#kiro', label: 'Platform' },
  { href: `${REPO_URL}/blob/main/README.md`, label: 'Docs' },
  // No blog exists yet. Points at the repository until one does.
  { href: REPO_URL, label: 'Blog' },
] as const;

export const NAV_ACTIONS = {
  signUp: { label: 'Sign up', href: GET_STARTED_URL },
  primary: { label: 'Get started', href: GET_STARTED_URL },
} as const;

export const FOOTER_COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', href: '#how-it-works' },
      { label: 'Solutions', href: '#solutions' },
      { label: 'Built with Kiro', href: '#kiro' },
    ],
  },
  {
    title: 'Platform',
    links: [
      { label: 'Architecture', href: `${REPO_URL}/blob/main/ARCHITECTURE.md` },
      { label: 'Security', href: `${REPO_URL}/blob/main/SECURITY.md` },
      { label: 'Roadmap', href: `${REPO_URL}/blob/main/ROADMAP.md` },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Docs', href: `${REPO_URL}/blob/main/README.md` },
      { label: 'Quickstart', href: `${REPO_URL}#quickstart` },
      { label: 'Kiro usage', href: `${REPO_URL}/blob/main/docs/kiro-usage.md` },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'GitHub', href: REPO_URL },
      { label: 'Contributing', href: `${REPO_URL}/blob/main/CONTRIBUTING.md` },
      { label: 'MIT License', href: `${REPO_URL}/blob/main/LICENSE` },
    ],
  },
] as const;

export const SOCIAL = [{ label: 'Lathe on GitHub', href: REPO_URL, icon: 'github' }] as const;

/** Every claim on the page, for the claims test. Each one renders exactly one status. */
export const ALL_CLAIMS: readonly Pick<Claim, 'id' | 'status' | 'evidence'>[] = [
  WORKFLOW,
  ...SOLUTIONS.apps,
  SOLUTIONS.foundation,
  ...KIROWEEN.cards,
  BUILT_WITH_KIRO,
];
