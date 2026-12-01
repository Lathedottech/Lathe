/**
 * Engine composition root (task P5-08). The only Engine file that imports `integrations/*`.
 * It reads and validates the environment, builds the ports, calls `createEngine` and starts
 * the API. No business logic lives here. Secrets come from environment variables only and
 * are never logged: a validation failure prints variable names, not values.
 */
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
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
  Worktree,
  buildSandboxRunArgs,
  createDockerSpawn,
  createGitRunner,
  nodeCommandRunner,
  pickDockerEnv,
  removeDir,
  worktreeSandboxResolvers,
  type CommandRunner,
  type FakeScript,
  type GitRunner,
  type SpawnFn,
} from '@lathe/kiro-integration';
import type { KiroAdapter, SandboxCreateInput } from '@lathe/shared-contracts';
import { createFoundationExecutor, engineAuthz } from './api/index.js';
import { createEngine, type Engine, type EnginePorts } from './composition.js';
import { createRedactingLogger } from './log.js';
import {
  createAgentSandboxProviders,
  createTreeExporter,
  createVerifierSandboxProvider,
  type AgentBackend,
} from './providers/index.js';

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
  /** Docker volume holding the one-time Kiro device login. Mounted into agent sandboxes only. */
  LATHE_KIRO_SESSION_VOLUME: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/)
    .default('lathe-kiro-session'),
  /** Image of the ephemeral Postgres a verifier gets. Prefer a digest-pinned reference. */
  LATHE_VERIFIER_POSTGRES_IMAGE: z
    .string()
    .regex(/^[a-z0-9./_-]+(:[A-Za-z0-9._-]+)?(@sha256:[a-f0-9]{64})?$/)
    .default('postgres:16'),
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

/** Ports for a run against real Docker, Kiro and GitHub (P5-08). */
export function buildPorts(
  env: EngineEnv,
  baseCommit: string,
  commands: CommandRunner = nodeCommandRunner,
): EnginePorts {
  const dockerEnv = pickDockerEnv(process.env);
  const [owner, repo] = env.LATHE_GITHUB_REPO.split('/') as [string, string];
  const git = createGitRunner(commands, dockerEnv);
  const sandboxConfig = {
    image: env.LATHE_SANDBOX_IMAGE,
    egressAllowlist: [...KIRO_EGRESS_HOSTS],
    allowCommands: false,
  };
  const agents = createAgentSandboxProviders({
    runner: commands,
    dockerEnv,
    git,
    baseCommit: baseCommit as SandboxCreateInput['baseCommit'],
    sandboxConfig,
    backend: createAgentBackend({ env, dockerEnv, commands, git }),
  });
  const verifiers = createVerifierSandboxProvider(
    {
      runner: commands,
      dockerEnv,
      buildRunArgs: (spec, context) => buildSandboxRunArgs(spec, context),
      exportTree: createTreeExporter({
        git,
        commands,
        repoDir: env.LATHE_REPO_DIR,
        hostEnv: dockerEnv,
      }),
      verifierDockerfile: path.join(
        env.LATHE_REPO_DIR,
        'integrations',
        'kiro',
        'sandbox-image',
        'verifier.Dockerfile',
      ),
      removeDir: (dir) => removeDir(dir, commands),
      postgresImage: env.LATHE_VERIFIER_POSTGRES_IMAGE,
      repoDir: env.LATHE_REPO_DIR,
    },
    agents.liveAgentSandboxes,
  );
  return {
    adapter:
      env.LATHE_KIRO_MODE === 'real' ? createRealKiroAdapter(dockerEnv) : createFakeKiroAdapter(),
    plannerSandboxes: agents.planner,
    buildSandboxes: agents.build,
    verifierSandboxes: verifiers,
    delivery: new GitHubDeliveryClient({
      token: env.LATHE_GITHUB_TOKEN,
      owner,
      repo,
      baseBranch: 'main',
    }),
  };
}

/**
 * Agent backend over the P4-02 sandbox runner and the P4-03 worktree. The worktree lives under
 * the OS temp dir, outside `LATHE_REPO_DIR` (the trusted repo). The session volume is mounted
 * for agents only. `commands` runs git and docker; tests pass a fake docker runner.
 */
export function createAgentBackend(options: {
  env: Pick<EngineEnv, 'LATHE_REPO_DIR' | 'LATHE_EGRESS_PROXY_IMAGE' | 'LATHE_KIRO_SESSION_VOLUME'>;
  dockerEnv: Readonly<Record<string, string>>;
  commands: CommandRunner;
  git: GitRunner;
  newId?: () => string;
}): AgentBackend {
  const { env, dockerEnv, commands, git } = options;
  return {
    createWorktree: (input) =>
      Worktree.create({ repoDir: env.LATHE_REPO_DIR, git, commands }, input),
    async startSandbox({ worktree, spec, input, runner }) {
      if (!(worktree instanceof Worktree)) throw new Error('agent sandboxes need a Worktree');
      const resolvers = worktreeSandboxResolvers(worktree, env.LATHE_KIRO_SESSION_VOLUME);
      const sandboxRunner = new DockerSandboxRunner({
        runner,
        proxyImage: env.LATHE_EGRESS_PROXY_IMAGE,
        dockerEnv,
        repoRoot: env.LATHE_REPO_DIR,
        newId: options.newId ?? ((): string => randomBytes(8).toString('hex')),
        resolveHostMounts: resolvers.resolveHostMounts,
        resolveGitDir: resolvers.resolveGitDir,
      });
      try {
        return { handle: await sandboxRunner.create(spec, input), dispose: resolvers.dispose };
      } catch (error) {
        await resolvers.dispose().catch(() => undefined);
        throw error;
      }
    },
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

/**
 * Serves Better Auth under `/auth/*` (sign-in, sign-out, session), the path the Workspace
 * proxies to. It is an `onRequest` hook, not a route, because the route registry requires an
 * Engine permission and these requests are what establish the identity. Better Auth applies
 * its own origin check and rate limit. Sign-up stays closed (`allowSignUp` is off). The
 * CSRF hook of the API server runs first for state-changing requests.
 */
export function mountAuth(
  app: Engine['api']['app'],
  auth: { handler: (request: Request) => Promise<Response> },
): void {
  app.addHook('onRequest', async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? '';
    if (pathname !== '/auth' && !pathname.startsWith('/auth/')) return;
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') headers.set(name, value);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      for await (const chunk of request.raw as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > 64 * 1024) {
          return reply
            .status(413)
            .send({ code: 'bad_request', message: 'body too large', requestId: request.id });
        }
        chunks.push(chunk);
      }
    }
    const body = Buffer.concat(chunks);
    const response = await auth.handler(
      new Request(new URL(request.url, `http://${request.headers.host ?? 'localhost'}`), {
        method: request.method,
        headers,
        ...(body.length > 0 ? { body: new Uint8Array(body) } : {}),
      }),
    );
    reply.status(response.status);
    for (const [name, value] of response.headers) {
      if (name !== 'set-cookie') void reply.header(name, value);
    }
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) void reply.header('set-cookie', cookies);
    return reply.send(Buffer.from(await response.arrayBuffer()));
  });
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
  const baseCommit = await headCommit(env.LATHE_REPO_DIR);
  const engine = createEngine(
    {
      db,
      executor: createFoundationExecutor({ db, auth }, engineAuthz),
      publicOrigin: origin,
      baseCommit,
      sandbox: { image: env.LATHE_SANDBOX_IMAGE, egressAllowlist: [...KIRO_EGRESS_HOSTS] },
      timeouts: { planMs: 300_000, buildMs: 900_000, repairMs: 900_000, verifyMs: 1_200_000 },
      orgIds: env.LATHE_ENGINE_ORG_IDS.split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    },
    buildPorts(env, baseCommit),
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
  mountAuth(engine.api.app, auth);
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
