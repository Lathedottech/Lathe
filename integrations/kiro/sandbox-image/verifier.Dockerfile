# Per-commit verifier image (task P5-08). Built by the Engine as lathe/verifier:<sha12> from the
# clean `git archive` export of the trusted base commit (the build context). Never built from
# a patched tree: the agent patch is applied later, inside the verifier container.
# Network is used at build time only (pnpm install); verifier containers run with no route out.
FROM node:22-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# Same pnpm version as the root package.json packageManager field. Installed as a plain global
# binary, not through corepack: gates run with a minimal environment and no network, and
# corepack would try to download pnpm again (EAI_AGAIN registry.npmjs.org).
ENV COREPACK_ENABLE_STRICT=0
RUN corepack disable \
 && npm install -g pnpm@9.15.9 \
 && pnpm --version
RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin agent \
 && mkdir /workspace && chown 10001:10001 /workspace
COPY --chown=10001:10001 . /workspace
USER 10001:10001
WORKDIR /workspace
RUN pnpm install --frozen-lockfile
ENTRYPOINT ["sleep", "infinity"]
