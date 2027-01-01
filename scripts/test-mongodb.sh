#!/usr/bin/env bash
# Isolated platform and target clusters. Never use configured workspace credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
engine=${WORKFLOW_E2E_ENGINE:-podman}
if [[ "$engine" == podman && -S "${XDG_RUNTIME_DIR:-}/podman/podman.sock" ]]; then
 export CONTAINER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"
fi
ids=()
cleanup(){ for id in "${ids[@]}"; do "$engine" stop -t 1 "$id" >/dev/null || true; done; }
trap cleanup EXIT
export POSTGRES_HOST=127.0.0.1 POSTGRES_USER=workflow POSTGRES_DB=platform WORKFLOW_ENV=local EXECUTION_MODE=in-process TEST_REDIS=0 OTEL_EXPORTER_OTLP_ENDPOINT=""
export POSTGRES_PASSWORD="$(openssl rand -hex 24)" MONGODB_FIXTURE_PASSWORD="$(openssl rand -hex 24)" WORKFLOW_CREDENTIAL_KEYS="test:$(openssl rand -hex 32)"
export MONGO_INITDB_ROOT_USERNAME=fixture_admin MONGO_INITDB_ROOT_PASSWORD="$(openssl rand -hex 24)"
pg=$("$engine" run --rm -d -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD -p 127.0.0.1::5432 docker.io/library/postgres:17-alpine)
ids+=("$pg")
id=$("$engine" run --rm -d -e MONGO_INITDB_ROOT_USERNAME -e MONGO_INITDB_ROOT_PASSWORD -e MONGODB_FIXTURE_PASSWORD -p 127.0.0.1::27017 docker.io/library/mongo:8.0)
ids+=("$id")
POSTGRES_PORT=$("$engine" port "$pg" 5432/tcp | cut -d: -f2)
MONGODB_FIXTURE_PORT=$("$engine" port "$id" 27017/tcp | cut -d: -f2)
[[ "$POSTGRES_PORT" =~ ^[0-9]+$ && "$MONGODB_FIXTURE_PORT" =~ ^[0-9]+$ ]]
export POSTGRES_PORT MONGODB_FIXTURE_PORT
for i in {1..90}; do
 if "$engine" exec "$id" sh -c 'test "$(cat /proc/1/comm)" = mongod && mongosh --quiet --eval "db.adminCommand({ping:1})"' >/dev/null 2>&1 && "$engine" exec "$pg" pg_isready -h 127.0.0.1 -U workflow -d platform >/dev/null; then break; fi
 sleep 1
done
"$engine" exec "$id" mongosh --quiet --eval '
db.getSiblingDB("admin").auth(process.env.MONGO_INITDB_ROOT_USERNAME,process.env.MONGO_INITDB_ROOT_PASSWORD);
const sales=db.getSiblingDB("sales");
sales.createUser({user:"app_writer",pwd:process.env.MONGODB_FIXTURE_PASSWORD,roles:["readWrite"]});
sales.createCollection("orders");
' >/dev/null
cd tests/integration
bun test mongodb.test.ts migrations.test.ts
