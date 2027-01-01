#!/usr/bin/env bash
# Isolated platform and target clusters. Never use configured workspace credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
engine=${WORKFLOW_E2E_ENGINE:-podman}
if [[ "$engine" == podman && -S "${XDG_RUNTIME_DIR:-}/podman/podman.sock" ]]; then
 export CONTAINER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"
fi
ids=()
mongo=""
cleanup(){ for id in "${ids[@]}" "$mongo"; do [[ -n "$id" ]] || continue; "$engine" stop -t 1 "$id" >/dev/null || true; done; }
trap cleanup EXIT
export POSTGRES_HOST=127.0.0.1 POSTGRES_USER=workflow POSTGRES_DB=platform WORKFLOW_ENV=local EXECUTION_MODE=in-process TEST_REDIS=0 OTEL_EXPORTER_OTLP_ENDPOINT=""
export POSTGRES_PASSWORD="$(openssl rand -hex 24)" WORKFLOW_CREDENTIAL_KEYS="test:$(openssl rand -hex 32)"
pg=$("$engine" run --rm -d -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD -p 127.0.0.1::5432 docker.io/library/postgres:17-alpine)
ids+=("$pg")
source scripts/mongodb-fixture.sh
start_mongodb_fixture
POSTGRES_PORT=$("$engine" port "$pg" 5432/tcp | cut -d: -f2)
[[ "$POSTGRES_PORT" =~ ^[0-9]+$ ]]
export POSTGRES_PORT
for i in {1..30};do
 if "$engine" exec "$pg" pg_isready -h 127.0.0.1 -U workflow -d platform >/dev/null;then break;fi
 sleep 1
done
cd tests/integration
bun test mongodb.test.ts migrations.test.ts
