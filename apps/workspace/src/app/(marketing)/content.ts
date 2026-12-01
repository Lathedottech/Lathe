/**
 * Every claim the landing page makes (task P9-01), with the repository artifact
 * that proves it. The page renders only from this file, so no sentence can
 * reach the page without an entry here.
 *
 * Rules (docs/design/landing-claims.md):
 * - `built`: merged on `main` with tests. Evidence is repository paths on `main`.
 * - `in-progress`: code exists in an open pull request. Evidence includes the PR URL.
 * - `planned`: designed, not built. Evidence is the design document.
 * - No pricing, no invented numbers, no "production ready", no deployment claims.
 *
 * `landing.test.tsx` checks that every evidence path exists and that
 * docs/design/landing-claims.md lists every claim id.
 */

export const REPO_URL = 'https://github.com/Lathedottech/Lathe';

/** Demo video link. Keep empty until the video exists: the button renders only when set. */
export const DEMO_VIDEO_URL = '';

export type ClaimStatus = 'built' | 'in-progress' | 'planned';

export interface Claim {
  /** Stable id, listed in docs/design/landing-claims.md. */
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly status: ClaimStatus;
  /** Repository paths (relative to the root) and, for `in-progress`, a pull request URL. */
  readonly evidence: readonly string[];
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

export const HERO = {
  pill: 'Agentic Software Factory · Pre-alpha · Kiroween 2026',
  title: 'Lathe: your Mini Software Factory',
  sub: 'Build, verify and deliver applications with AI agents.',
  lead: 'An agent writes the code. Lathe verifies it with deterministic gates the agent cannot edit, and a human approves what ships.',
  notice: 'Each part below says whether it is built, in review or planned.',
  metaTitle: 'Lathe, Mini Software Factory',
  metaDescription:
    'Lathe, Mini Software Factory. Build, verify and deliver applications with AI agents. Deterministic gates the agent cannot edit, and a human approves what ships.',
} as const;

export type StepIcon = 'specify' | 'build' | 'verify' | 'deliver';

export interface StepClaim extends Claim {
  readonly icon: StepIcon;
  readonly name: string;
}

/** The four steps of the loop. Status is per step; the loop as a whole is `WORKFLOW`. */
export const STEPS: readonly StepClaim[] = [
  {
    id: 'step-specify',
    icon: 'specify',
    name: 'Specify',
    title: 'Specify',
    text: 'A human writes the spec. A planner agent drafts the task plan and a human approves it.',
    status: 'built',
    evidence: [
      'services/factory-engine/src/pipeline/plan.ts',
      'services/factory-engine/src/pipeline/plan.test.ts',
      'services/factory-engine/src/approvals/approvals.ts',
    ],
  },
  {
    id: 'step-build',
    icon: 'build',
    name: 'Build',
    title: 'Build',
    text: 'A builder agent changes code in a fresh sandbox. The Engine rejects patches outside the plan.',
    status: 'built',
    evidence: [
      'services/factory-engine/src/pipeline/build.ts',
      'services/factory-engine/src/pipeline/build.test.ts',
      'integrations/kiro/src/sandbox/docker-sandbox.ts',
    ],
  },
  {
    id: 'step-verify',
    icon: 'verify',
    name: 'Verify',
    title: 'Verify',
    text: 'A fresh container re-runs every gate. Only the Engine records a pass. Failures go to a bounded repair agent.',
    status: 'in-progress',
    evidence: [
      `${REPO_URL}/pull/45`,
      'packages/verification-harness/src/runner.ts',
      'packages/verification-harness/suites/tenant-isolation/run.ts',
    ],
  },
  {
    id: 'step-deliver',
    icon: 'deliver',
    name: 'Deliver',
    title: 'Deliver',
    text: 'The Engine opens a draft pull request with evidence. A human reviews and merges it.',
    status: 'in-progress',
    evidence: [`${REPO_URL}/pull/53`, 'docs/architecture/06-github-delivery.md'],
  },
];

/** The loop as a whole. In review until a real end-to-end run is recorded (task P5-07). */
export const WORKFLOW: Claim = {
  id: 'workflow-loop',
  title: 'The whole loop',
  text: 'Plan and build are on main. Independent verification, repair, demo fault injection and delivery are in review. A full run from spec to draft pull request, with real Kiro, has not been recorded yet.',
  status: 'in-progress',
  evidence: [
    `${REPO_URL}/pull/45`,
    `${REPO_URL}/pull/53`,
    'docs/architecture/05-verification-repair-loop.md',
  ],
};

/** A small joke that names a real behavior (docs/design/landing-claims.md). */
export const GHOST_LINE =
  'Boo. If an agent drops the tenant filter, Lathe catches it. Tenant isolation is checked by a gate the agent cannot edit.';

export const APPS: readonly Claim[] = [
  {
    id: 'app-support-desk',
    title: 'Support Desk',
    text: 'Tickets with due times and breach status, requester and staff views, built on the foundation.',
    status: 'built',
    evidence: [
      'apps/support-desk/src/server/app.integration.test.ts',
      'apps/support-desk/src/sla/sla.test.ts',
      'docs/reports/P6-05-frontend.md',
    ],
  },
  {
    id: 'app-team-operations',
    title: 'Team Operations',
    text: 'Teams, projects and tasks with scoped visibility, built on the same foundation.',
    status: 'built',
    evidence: [
      'apps/team-operations/src/server/app.integration.test.ts',
      'docs/reports/P7-02-backend.md',
      'docs/reports/P7-04-frontend.md',
    ],
  },
];

export type PlatformIcon = 'foundation' | 'kiro' | 'verification' | 'agents';

export interface PlatformClaim extends Claim {
  readonly icon: PlatformIcon;
}

export const PLATFORM: readonly PlatformClaim[] = [
  {
    id: 'platform-foundation',
    icon: 'foundation',
    title: 'Application Foundation',
    text: 'Sign-in, organizations, roles, row-level security for every tenant table, deny-by-default actions and an append-only audit log.',
    status: 'built',
    evidence: [
      'packages/application-foundation/migrations/0002_tenancy_rls.sql',
      'packages/application-foundation/src/tenancy/tenancy.integration.test.ts',
      'packages/application-foundation/src/authz/authz.integration.test.ts',
      'packages/application-foundation/src/audit/audit.ts',
    ],
  },
  {
    id: 'platform-kiro',
    icon: 'kiro',
    title: 'Kiro Integration',
    text: 'Kiro CLI over the Agent Client Protocol in a hardened container: no root, no added capabilities, read-only file system, egress allow-list, no MCP servers.',
    status: 'built',
    evidence: [
      'integrations/kiro/src/adapter.ts',
      'integrations/kiro/src/sandbox/docker-args.test.ts',
      'integrations/kiro/agents/builder.json',
      'docs/spikes/kiro-acp.md',
    ],
  },
  {
    id: 'platform-verification',
    icon: 'verification',
    title: 'Verification',
    text: 'Deterministic gates agents cannot edit: protected paths, build and test integrity, tenant isolation, and the RBAC matrix with deny-by-default.',
    status: 'built',
    evidence: [
      'packages/verification-harness/src/gates/protected-paths.ts',
      'packages/verification-harness/suites/tenant-isolation/tenant-isolation.test.ts',
      'packages/verification-harness/suites/rbac/rbac.test.ts',
    ],
  },
  {
    id: 'platform-agents',
    icon: 'agents',
    title: 'Agent Roles',
    text: 'A Planner drafts the task plan, a Builder changes code, and a Repair agent fixes failures from gate evidence. Each role has its own profile and write paths.',
    status: 'built',
    evidence: [
      'integrations/kiro/agents/planner.json',
      'integrations/kiro/agents/builder.json',
      'integrations/kiro/agents/repair.json',
    ],
  },
];

export const KIRO: Claim = {
  id: 'kiro-dev-time',
  title: 'Built with Kiro',
  text: 'Lathe is built with Kiro: specs, steering files, hooks and custom agents, each agent limited to the folders it owns. All of it is in the repository.',
  status: 'built',
  evidence: ['.kiro/agents', '.kiro/steering', '.kiro/specs', 'docs/kiro-usage.md'],
};

export const NAV = [
  { href: '#product', label: 'Product' },
  { href: '#solutions', label: 'Solutions' },
  { href: '#platform', label: 'Platform' },
  { href: `${REPO_URL}/blob/main/README.md`, label: 'Docs' },
  { href: REPO_URL, label: 'GitHub' },
] as const;

/** The planted-bug section. Illustrates the demo scenario (P5-07); its status is WORKFLOW's. */
export const PLANTED = {
  gate: 'tenant-isolation gate',
  scare: "Boo. Org B can read Org A's tickets.",
  label: 'injected by Lathe',
  resolution:
    'The tenant-isolation gate caught it. Kiro repaired it. A fresh verifier passed. A human approved the draft PR.',
} as const;

export const SIGN_IN_URL = '/sign-in';

export const KIRO_USAGE_URL = `${REPO_URL}/blob/main/docs/kiro-usage.md`;

export const FOOTER_LINKS = [
  { href: REPO_URL, label: 'GitHub' },
  { href: `${REPO_URL}/blob/main/README.md`, label: 'Docs' },
  { href: `${REPO_URL}/blob/main/ARCHITECTURE.md`, label: 'Architecture' },
  { href: `${REPO_URL}/blob/main/SECURITY.md`, label: 'Security' },
  { href: `${REPO_URL}/blob/main/LICENSE`, label: 'MIT License' },
] as const;

/** Every claim on the page, for the claims test. */
export const ALL_CLAIMS: readonly Pick<Claim, 'id' | 'status' | 'evidence'>[] = [
  ...STEPS,
  WORKFLOW,
  ...APPS,
  ...PLATFORM,
  KIRO,
];
