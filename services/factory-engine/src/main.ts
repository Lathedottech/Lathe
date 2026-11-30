/**
 * Engine composition root (task P5-08). The only Engine file that imports `integrations/*`.
 * It reads and validates the environment, builds the ports, calls `createEngine` and starts
 * the API. No business logic lives here. Secrets come from environment variables only and
 * are never logged: a validation failure prints variable names, not values.
 */
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';
import { createAuth } from '@lathe/application-foundation';
import { GitHubDeliveryClient } from '@lathe/github-delivery';
import {
  AcpKiroAdapter,
  DockerSandboxRunner,
  FakeAcpServer,
  KIRO_EGRESS_HOSTS,
  createDockerSpawn,
  nodeCommandRunner,
  pickDockerEnv,
  type FakeScript,
  type SpawnFn,
} from '@lathe/kiro-integration';
import type { KiroAdapter, SandboxHandle } from '@lathe/shared-contracts';
import { createFoundationExecutor, engineAuthz } from './api/index.js';
import { createEngine, type Engine, type EnginePorts } from './composition.js';
import { createRedactingLogger } from './log.js';

const execFileAsync = promisify(execFile);

const Digest = (repo: string) =>
  z.string().regex(new RegExp(`^lathe/${repo}@sha256:[a-f0-9]{64}$`));

/** Every variable the Engine reads. Names only are documented in `.env.example`. */
export const EngineEnv = z.object({
  POSTGRES_HOST: z.string().min(1).default('127.0.0.1'),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().min(1),
  LATHE_DB_APP_ROLE: z.string().min(1),
  LATHE_DB_APP_PASSWORD: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  LATHE_ENGINE_PUBLIC_ORIGIN: z.url(),
  LATHE_ENGINE_HOST: z.string().min(1).default('127.0.0.1'),
  LATHE_ENGINE_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Comma-separated org ids whose runs are resumed at startup. */
  LATHE_ENGINE_ORG_IDS: z.string().default(''),
  LATHE_KIRO_MODE: z.enum(['fake', 'real']),
  LATHE_SANDBOX_IMAGE: Digest('sandbox'),
  LATHE_EGRESS_PROXY_IMAGE: Digest('egress-proxy'),
  LATHE_REPO_DIR: z.string().min(1),
  LATHE_GITHUB_TOKEN: z.string().min(1),
  LATHE_GITHUB_REPO: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
});
export type EngineEnv = z.infer<typeof EngineEnv>;

/** Parses the environment. The error names the failing variables and never their values. */
export function loadEngineEnv(source: Readonly<Record<string, string | undefined>>): EngineEnv {
  const parsed = EngineEnv.safeParse(source);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join('.')))];
    throw new Error(`Invalid Engine environment: ${names.join(', ')}`);
  }
  return parsed.data;
}

/** A path the real run needs that is not implemented here yet. Listed in the P5-08 report. */
export class NotImplementedError extends Error {
  override readonly name = 'NotImplementedError';
}

/**
 * Scripted fake agent for `LATHE_KIRO_MODE=fake`. The planner answers with one task over the
 * first target path of the spec it was given. Builder and repair agents only reply with text:
 * the sandbox, not the agent output, produces the patch.
 */
export function fakeScriptFor(profile: string, prompt: string): FakeScript {
  const text = (t: string): FakeScript => ({
    promptSteps: [
      {
        do: 'update',
        update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: t } },
      },
    ],
  });
  if (profile !== 'planner') return text('done');
  const fence = '=====LATHE-SPEC-DATA=====';
  // The fence also appears once in the instruction line, so the data is the second-to-last part.
  const parts = prompt.split(fence);
  const body = parts[parts.length - 2] ?? '{}';
  const spec = JSON.parse(body) as {
    title: string;
    targetPaths: string[];
    acceptanceChecks: { id: string }[];
  };
  const plan = {
    tasks: [
      {
        key: 'T1',
        title: spec.title,
        paths: spec.targetPaths.slice(0, 1),
        acceptanceChecks: spec.acceptanceChecks.map((c) => c.id),
        dependsOn: [],
      },
    ],
  };
  return text(JSON.stringify(plan));
}

/** Adapter over the in-memory fake ACP server. For tests and `LATHE_KIRO_MODE=fake`. */
export function createFakeKiroAdapter(): KiroAdapter {
  const spawn: SpawnFn = ({ request }) =>
    new FakeAcpServer(fakeScriptFor(request.agentProfile, request.prompt)).process;
  return new AcpKiroAdapter({ spawn });
}

/**
 * Real adapter: `kiro-cli acp` runs inside the sandbox through `docker exec`. Runtime
 * sessions carry no MCP servers (set by every pipeline step).
 */
export function createRealKiroAdapter(dockerEnv: Readonly<Record<string, string>>): KiroAdapter {
  return new AcpKiroAdapter({ spawn: createDockerSpawn(dockerEnv) });
}

function notImplemented(what: string): never {
  throw new NotImplementedError(
    `${what} is not implemented: it needs the P4-03 worktree and a verifier container runner`,
  );
}

/** Ports for a run against real Docker, Kiro and GitHub. Not exercised by tests. */
export function buildPorts(env: EngineEnv): EnginePorts {
  const dockerEnv = pickDockerEnv(process.env);
  const [owner, repo] = env.LATHE_GITHUB_REPO.split('/') as [string, string];
  // Constructed so a bad image reference or id fails at startup, not mid-run.
  new DockerSandboxRunner({
    runner: nodeCommandRunner,
    proxyImage: env.LATHE_EGRESS_PROXY_IMAGE,
    dockerEnv,
    repoRoot: env.LATHE_REPO_DIR,
    newId: () => randomBytes(8).toString('hex'),
    resolveHostMounts: () => notImplemented('Worktree host mounts'),
    resolveGitDir: () => notImplemented('Trusted git directory'),
  });
  return {
    adapter:
      env.LATHE_KIRO_MODE === 'real' ? createRealKiroAdapter(dockerEnv) : createFakeKiroAdapter(),
    plannerSandboxes: { create: (): Promise<SandboxHandle> => notImplemented('Planner sandbox') },
    buildSandboxes: { create: (): Promise<SandboxHandle> => notImplemented('Build sandbox') },
    verifierSandboxes: {
      liveAgentSandboxes: () => Promise.resolve([]),
      create: () => notImplemented('Verifier sandbox'),
    },
    delivery: new GitHubDeliveryClient({
      token: env.LATHE_GITHUB_TOKEN,
      owner,
      repo,
      baseBranch: 'main',
    }),
  };
}

async function headCommit(repoDir: string): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], {
    env: {
      PATH: process.env['PATH'] ?? '',
      ...(process.env['SystemRoot'] ? { SystemRoot: process.env['SystemRoot'] } : {}),
    },
  });
  return stdout.trim();
}

export interface RunningEngine {
  readonly engine: Engine;
  stop(): Promise<void>;
}

/** Starts the Engine: validate env, wire, listen, resume non-terminal runs. */
export async function startEngine(
  source: Readonly<Record<string, string | undefined>> = process.env,
): Promise<RunningEngine> {
  const env = loadEngineEnv(source);
  const pool = new pg.Pool({
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    database: env.POSTGRES_DB,
    user: env.LATHE_DB_APP_ROLE,
    password: env.LATHE_DB_APP_PASSWORD,
    max: 10,
  });
  const db = drizzle({ client: pool });
  const origin = new URL(env.LATHE_ENGINE_PUBLIC_ORIGIN).origin;
  const auth = createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin,
    trustedOrigins: [origin],
  });
  const engine = createEngine(
    {
      db,
      executor: createFoundationExecutor({ db, auth }, engineAuthz),
      publicOrigin: origin,
      baseCommit: await headCommit(env.LATHE_REPO_DIR),
      sandbox: { image: env.LATHE_SANDBOX_IMAGE, egressAllowlist: [...KIRO_EGRESS_HOSTS] },
      timeouts: { planMs: 300_000, buildMs: 900_000, repairMs: 900_000, verifyMs: 1_200_000 },
      orgIds: env.LATHE_ENGINE_ORG_IDS.split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    },
    buildPorts(env),
    {
      log: createRedactingLogger(
        [
          env.BETTER_AUTH_SECRET,
          env.LATHE_DB_APP_PASSWORD,
          env.LATHE_GITHUB_TOKEN,
          source['KIRO_API_KEY'],
        ],
        (line) => {
          console.log(line);
        },
      ),
    },
  );
  await engine.api.app.listen({ host: env.LATHE_ENGINE_HOST, port: env.LATHE_ENGINE_PORT });
  await engine.resume();
  return {
    engine,
    async stop() {
      await engine.close();
      await engine.idle();
      await pool.end();
    },
  };
}

// Runs only when this file is the entry point, so tests can import the helpers above.
if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  startEngine().then(
    (running) => {
      const shutdown = (): void => {
        void running.stop().then(
          () => process.exit(0),
          () => process.exit(1),
        );
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : 'Engine failed to start');
      process.exit(1);
    },
  );
}
