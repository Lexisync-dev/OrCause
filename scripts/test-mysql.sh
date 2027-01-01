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
export POSTGRES_PASSWORD="$(openssl rand -hex 24)" MYSQL_FIXTURE_PASSWORD="$(openssl rand -hex 24)" WORKFLOW_CREDENTIAL_KEYS="test:$(openssl rand -hex 32)"
export MYSQL_ROOT_PASSWORD="$(openssl rand -hex 24)" MYSQL_DATABASE=sales
pg=$("$engine" run --rm -d -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD -p 127.0.0.1::5432 docker.io/library/postgres:17-alpine)
ids+=("$pg")
id=$("$engine" run --rm -d -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE -p 127.0.0.1::3306 docker.io/library/mysql:8.4)
ids+=("$id")
POSTGRES_PORT=$("$engine" port "$pg" 5432/tcp | cut -d: -f2)
MYSQL_FIXTURE_PORT=$("$engine" port "$id" 3306/tcp | cut -d: -f2)
[[ "$POSTGRES_PORT" =~ ^[0-9]+$ && "$MYSQL_FIXTURE_PORT" =~ ^[0-9]+$ ]]
export POSTGRES_PORT MYSQL_FIXTURE_PORT
for i in {1..90}; do
 if "$engine" exec "$id" mysqladmin ping -h127.0.0.1 >/dev/null 2>&1 && "$engine" exec "$pg" pg_isready -h 127.0.0.1 -U workflow -d platform >/dev/null; then break; fi
 sleep 1
done
"$engine" exec -i "$id" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot sales' <<SQL
CREATE USER 'app_writer'@'%' IDENTIFIED BY '$MYSQL_FIXTURE_PASSWORD';
CREATE TABLE orders(id INT PRIMARY KEY, label VARCHAR(64) NOT NULL) ENGINE=InnoDB;
CREATE TABLE restricted(id INT);
CREATE TABLE composite(a INT,b INT,PRIMARY KEY(a,b));
GRANT SELECT ON sales.composite TO 'app_writer'@'%';
CREATE TABLE changes(id BIGINT UNSIGNED PRIMARY KEY,updated_at DATETIME(6) NOT NULL,nullable_time TIMESTAMP NULL,label VARCHAR(64));
INSERT INTO changes (id,updated_at,label) WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<51)
SELECT 9007199254740992+n,'2026-01-01 00:00:00.000001','new' FROM seq;
GRANT SELECT, UPDATE ON sales.changes TO 'app_writer'@'%';
CREATE TABLE legacy(id INT) ENGINE=MyISAM;
GRANT SELECT,INSERT ON sales.legacy TO 'app_writer'@'%';
GRANT SELECT,INSERT,UPDATE,DELETE ON sales.orders TO 'app_writer'@'%';
SQL
MYSQL_FIXTURE_PUBLIC_KEY=$("$engine" exec "$id" cat /var/lib/mysql/public_key.pem | tr -d '\000')
export MYSQL_FIXTURE_PUBLIC_KEY
cd tests/integration
bun test mysql.test.ts
