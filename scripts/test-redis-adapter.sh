#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
engine=${WORKFLOW_E2E_ENGINE:-podman}
export WORKFLOW_ENV=local
export REDIS_ADAPTER_FIXTURE_PASSWORD="$(openssl rand -hex 24)"
id=$("$engine" run --rm -d -e REDIS_ADAPTER_FIXTURE_PASSWORD -p 127.0.0.1::6379 docker.io/library/redis:7-alpine sh -ec 'exec redis-server --requirepass "$REDIS_ADAPTER_FIXTURE_PASSWORD"')
trap '"$engine" stop -t 1 "$id" >/dev/null' EXIT
REDIS_ADAPTER_FIXTURE_PORT=$("$engine" port "$id" 6379/tcp |cut -d: -f2)
[[ "$REDIS_ADAPTER_FIXTURE_PORT" =~ ^[0-9]+$ ]]
export REDIS_ADAPTER_FIXTURE_PORT
for i in {1..30}; do
 if "$engine" exec "$id" sh -ec 'export REDISCLI_AUTH="$REDIS_ADAPTER_FIXTURE_PASSWORD"; redis-cli ping' |grep -q PONG; then break; fi
 sleep 1
done
bun test packages/database-adapters/tests/redis.test.ts
