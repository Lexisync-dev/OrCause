#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
engine=${WORKFLOW_E2E_ENGINE:-podman}
export WORKFLOW_ENV=local RABBITMQ_DEFAULT_USER=fixture RABBITMQ_DEFAULT_PASS="$(openssl rand -hex 24)"
id=$("$engine" run --rm -d -p 127.0.0.1::5672 -e RABBITMQ_DEFAULT_USER -e RABBITMQ_DEFAULT_PASS -e RABBITMQ_SERVER_ADDITIONAL_ERL_ARGS="+S 2:2" docker.io/library/rabbitmq:4-alpine)
trap '"$engine" stop -t 2 "$id" >/dev/null' EXIT
port=$("$engine" port "$id" 5672/tcp|cut -d: -f2)
[[ "$port" =~ ^[0-9]+$ ]]
export RABBIT_FIXTURE_PORT="$port"
for i in {1..35};do
 if "$engine" logs "$id" 2>&1 | grep "Server startup complete" >/dev/null; then break; fi
 sleep 1
done
bun test packages/database-adapters/tests/rabbitmq.test.ts
