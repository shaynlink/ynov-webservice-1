#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_root="$(cd "$script_dir/.." && pwd)"

cleanup() {
  (cd "$project_root" && docker compose down -v >/dev/null 2>&1) || true
}

trap cleanup EXIT

cd "$project_root"

docker compose up -d --build

echo "Waiting for API Gateway on http://localhost:8080/health"

for attempt in {1..30}; do
  if curl -fsS http://localhost:8080/health >/tmp/ynov-health.json 2>/dev/null; then
    break
  fi

  if [[ "$attempt" == 30 ]]; then
    echo "Gateway did not become ready in time"
    exit 1
  fi

  sleep 2
done

echo "Gateway health response:"
cat /tmp/ynov-health.json

echo
echo "Running smoke checks against gateway routes"
curl -fsS http://localhost:8080/users/demo >/tmp/ynov-users.json
curl -fsS http://localhost:8080/orders/demo >/tmp/ynov-orders.json
curl -fsS http://localhost:8080/notifications/demo >/tmp/ynov-notifications.json
curl -fsS http://localhost:8080/aggregate/demo >/tmp/ynov-aggregate.json

echo "Smoke test completed successfully"
