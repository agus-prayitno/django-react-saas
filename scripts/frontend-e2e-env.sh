#!/usr/bin/env bash

set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
COMPOSE=(docker compose -p frontend-e2e -f "$ROOT/docker-compose.server.yml" -f "$ROOT/docker-compose.frontend-e2e.yml")
export RABBITMQ_AMQP_HOST_PORT=${RABBITMQ_AMQP_HOST_PORT:-25672}
export RABBITMQ_MANAGEMENT_HOST_PORT=${RABBITMQ_MANAGEMENT_HOST_PORT:-25673}
export DB_HOST_PORT=${DB_HOST_PORT:-25434}
export API_PORT=${API_PORT:-18000}

case "${1:-up}" in
  up)
    "${COMPOSE[@]}" up --build -d db initialize api frontend
    echo "Client: http://localhost:1234"
    echo "Admin:  http://localhost:1235"
    echo "Client account: e2e-client@example.test / LocalOnly-Test-2468"
    echo "Admin account:  e2e-admin@example.test / LocalOnly-Test-2468"
    ;;
  down)
    "${COMPOSE[@]}" down
    ;;
  reset)
    "${COMPOSE[@]}" down -v
    "${COMPOSE[@]}" up --build -d db initialize api frontend
    echo "Client: http://localhost:1234"
    echo "Admin:  http://localhost:1235"
    echo "Client account: e2e-client@example.test / LocalOnly-Test-2468"
    echo "Admin account:  e2e-admin@example.test / LocalOnly-Test-2468"
    ;;
  *)
    echo "Usage: $0 {up|down|reset}" >&2
    exit 2
    ;;
esac
