FROM docker.io/oven/bun:1.4.2 AS base
WORKDIR /app
COPY package.json bun.lock ./

FROM base AS manifests
COPY apps apps
COPY packages packages
COPY tests tests
COPY scripts/workspaces.mjs scripts/container-files.mjs scripts/
RUN bun scripts/container-files.mjs manifests && bun scripts/container-files.mjs runner

FROM base AS deps
COPY --from=manifests /manifests/ ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @workflow/runner

FROM docker.io/oven/bun:1.4.2 AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/ ./
COPY --from=manifests /runtime/ ./
COPY tooling/typescript tooling/typescript
COPY apps/runner/tsconfig.json apps/runner/
COPY apps/runner/src apps/runner/src
RUN mkdir -p /run/workflow/ipc && chown bun:bun /run/workflow/ipc && chmod 700 /run/workflow/ipc
USER bun
WORKDIR /app/apps/runner
CMD ["bun", "--no-env-file", "--no-install", "src/main.ts"]
