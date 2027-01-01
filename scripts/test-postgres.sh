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
export POSTGRES_PASSWORD="$(openssl rand -hex 24)" PG_FIXTURE_PASSWORD="$(openssl rand -hex 24)" WORKFLOW_CREDENTIAL_KEYS="test:$(openssl rand -hex 32)"
for name in platform external; do
 id=$("$engine" run --rm -d -e POSTGRES_DB="$name" -e POSTGRES_USER -e POSTGRES_PASSWORD -p 127.0.0.1::5432 docker.io/library/postgres:17-alpine)
 ids+=("$id")
 port=$("$engine" port "$id" 5432/tcp | cut -d: -f2)
 [[ "$port" =~ ^[0-9]+$ ]]
 if [[ "$name" == platform ]]; then export POSTGRES_PORT="$port"; else export PG_FIXTURE_PORT="$port"; fi
 for i in {1..30}; do
  if "$engine" exec "$id" pg_isready -h 127.0.0.1 -U workflow -d "$name" >/dev/null; then break; fi
  sleep 1
 done
done
"$engine" exec -i "$id" psql -v ON_ERROR_STOP=1 -U workflow -d external <<SQL
CREATE ROLE app_writer LOGIN PASSWORD '$PG_FIXTURE_PASSWORD';
CREATE TABLE orders(id integer PRIMARY KEY, label text NOT NULL);
CREATE TABLE restricted(id integer);
CREATE TABLE changes(id bigint PRIMARY KEY,updated_at timestamptz NOT NULL,label text);
INSERT INTO changes SELECT 9007199254740992+n,'2026-01-01T00:00:00.000001Z','new' FROM generate_series(1,51) n;
GRANT SELECT,UPDATE ON changes TO app_writer;
GRANT SELECT, INSERT, UPDATE, DELETE ON orders TO app_writer;
SQL
cd tests/integration
bun test postgres.test.ts migrations.test.ts
