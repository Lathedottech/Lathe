# Real run: Engine against Docker, Kiro and GitHub (task P5-08)

Status: Partial. The providers are real and unit and live tested. A full run needs the
verifier image and the harness gates described under "Known blockers". Nothing here is
required for tests: `LATHE_KIRO_MODE=fake` still drives the pipeline with the scripted agent,
but it also uses real Docker sandboxes.

Windows PowerShell, repository root. Docker must be running.

## 1. Environment

Names only. Put the values in a file outside the repository or in your shell. Never commit them.

| Name | Meaning |
|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB` | Engine database (default host `127.0.0.1`, port `5432`) |
| `LATHE_DB_APP_ROLE`, `LATHE_DB_APP_PASSWORD` | Non-owner app role of the Engine database |
| `BETTER_AUTH_SECRET` | At least 32 characters |
| `LATHE_ENGINE_PUBLIC_ORIGIN` | Origin browsers see, for example `http://127.0.0.1:4000` |
| `LATHE_ENGINE_HOST`, `LATHE_ENGINE_PORT` | Listen address (defaults `127.0.0.1`, `4000`) |
| `LATHE_ENGINE_ORG_IDS` | Comma-separated org ids whose runs are resumed at startup |
| `LATHE_KIRO_MODE` | `real` for Kiro, `fake` for the scripted agent |
| `LATHE_SANDBOX_IMAGE` | `lathe/sandbox@sha256:<64 hex>`, used for agent and verifier sandboxes |
| `LATHE_EGRESS_PROXY_IMAGE` | `lathe/egress-proxy@sha256:<64 hex>` |
| `LATHE_REPO_DIR` | The trusted checkout. Worktrees are created from it and live under the OS temp dir, outside it |
| `LATHE_KIRO_SESSION_VOLUME` | Docker volume with the Kiro login (default `lathe-kiro-session`). Mounted into agent sandboxes only |
| `LATHE_VERIFIER_POSTGRES_IMAGE` | Image of the ephemeral verifier database (default `postgres:16`; prefer a digest) |
| `LATHE_GITHUB_TOKEN`, `LATHE_GITHUB_REPO` | Fine-grained token for one repository (contents and pull requests), and `owner/name` |

Pin the images by digest:

```powershell
docker image inspect lathe/sandbox:p4-02 --format '{{index .RepoDigests 0}}'
docker image inspect lathe/egress-proxy:p4-02 --format '{{index .RepoDigests 0}}'
```

`.env.example` does not list `LATHE_KIRO_SESSION_VOLUME` and `LATHE_VERIFIER_POSTGRES_IMAGE` yet
(root config, owned by devops). Both have defaults.

## 2. One-time Kiro device login into the session volume

Do this once per machine. It needs a browser. The login stays in the volume, never in an
image, the repository or an environment variable.

```powershell
docker volume create lathe-kiro-session
# A new volume is owned by root; the sandbox user (10001) must be able to write to it.
docker run --rm --user 0:0 --entrypoint chown -v lathe-kiro-session:/v lathe/sandbox:p4-02 10001:10001 /v
docker run --rm -it --user 10001:10001 --entrypoint kiro-cli -e XDG_DATA_HOME=/home/agent/.kiro/data -v lathe-kiro-session:/home/agent/.kiro lathe/sandbox:p4-02 login --use-device-flow
```

The P0-04 spike used `kiro-cli login --license free --use-device-flow` (`docs/spikes/kiro-acp.md`).
Add `--license free` if the command asks for a license. Check the result:

```powershell
docker run --rm --user 10001:10001 --entrypoint kiro-cli -e XDG_DATA_HOME=/home/agent/.kiro/data -v lathe-kiro-session:/home/agent/.kiro lathe/sandbox:p4-02 whoami
```

The image entrypoint is `sleep`, so `--entrypoint kiro-cli` is required. `XDG_DATA_HOME` must be the same value the agent sandboxes use (the Engine sets it), or the login is not found. Login done Nov 30 by A (shows `Logged in with Builder ID`). The login runs without `--read-only` on purpose: only the volume must persist.

## 3. Start the Engine

```powershell
pnpm install
pnpm --filter @lathe/factory-engine exec tsx src/main.ts
```

`main.ts` validates the environment (names only in the error), builds the real providers and
listens. At startup it also resumes non-terminal runs of the orgs in `LATHE_ENGINE_ORG_IDS`.

## 4. Start a demo run

1. Sign in to the Engine as an operator and submit the spec of the demo module through the
   Engine API (`POST /v1/runs`, contract C4, `packages/shared-contracts/src/api.ts`).
2. Approve the plan (`POST` to the run's approval route) when the run reaches `PLANNED`.
3. The Engine builds in an agent sandbox, verifies in a fresh verifier, repairs (at most three
   attempts) and stops at `AWAITING_APPROVAL`.
4. Approve delivery. The Engine opens a draft PR. Merge is a human action.

Fault injection (the labeled tenant-isolation bug of P5-05) is accepted only on runs created
with the demo setting.

## 5. What the providers do

| Step | Containers and files |
|---|---|
| Plan, build, repair | Worktree at the base commit (target app and foundation only), egress network and proxy, one agent container with the session volume. Labels `lathe.run`, `lathe.role=agent`. Destroyed in `finally`, with the worktree |
| Verify | Clean export of the base commit (harness from that commit), stored patch applied, internal network, verifier container (no session volume, no egress), ephemeral Postgres (`lathe.role=postgres`). Everything with the run label is removed at the end |

Manual cleanup if the Engine was killed:

```powershell
docker ps -aq --filter label=lathe.run | ForEach-Object { docker rm -f -v $_ }
docker network ls -q --filter label=lathe.run | ForEach-Object { docker network rm $_ }
```

## 6. Opt-in live test

```powershell
$env:LATHE_LIVE_DOCKER = '1'
pnpm exec vitest run services/factory-engine/src/providers/verifier-live.test.ts
```

It needs a local image with `node` (`node:22-slim` by default, or `LATHE_LIVE_VERIFIER_IMAGE`)
and `postgres:16`.

## 7. Known blockers for a full run

- The verifier image. `lathe/sandbox` has no Node.js, no pnpm and no installed dependencies.
  The verifier mounts the clean tree at `/workspace` and runs
  `node /workspace/packages/verification-harness/bin/lathe-verify.mjs`, so the image
  (or a layer on top of it) must provide Node 22, `tsx` and `node_modules` for the harness and
  the target app. The harness is not yet told the database URL: the provider passes `DATABASE_URL`
  to `docker exec` by name, and the harness gates must read it.
- The report is read with `docker exec ... cat` and not `docker cp`: it is in `/tmp`, a tmpfs,
  and `docker cp` cannot read tmpfs mounts.
- The Kiro login of section 2 (human, once).
