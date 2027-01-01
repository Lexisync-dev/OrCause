#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
engine=${WORKFLOW_E2E_ENGINE:-podman}
export WORKFLOW_ENV=local
port=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
id=$("$engine" run --rm -d -p 127.0.0.1:"$port":9092 -e KAFKA_NODE_ID=1 -e KAFKA_PROCESS_ROLES=broker,controller -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 -e KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093 -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER -e KAFKA_ADVERTISED_LISTENERS="PLAINTEXT://127.0.0.1:$port" -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 -e KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 -e KAFKA_HEAP_OPTS="-Xmx384m -Xms256m" docker.io/apache/kafka:3.9.1)
trap '"$engine" stop -t 3 "$id" >/dev/null' EXIT
export KAFKA_FIXTURE_PORT="$port"
for i in {1..60};do
 if "$engine" logs "$id" 2>&1 |grep 'Kafka Server started' >/dev/null;then break;fi
 sleep 1
done
bun test packages/database-adapters/tests/kafka.test.ts
