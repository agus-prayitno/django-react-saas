#!/usr/bin/env bash

set -euo pipefail

APP=${1:-}
if [[ "$APP" != "client" && "$APP" != "admin" ]]; then
  echo "Usage: $0 {client|admin}" >&2
  exit 2
fi

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
FRONTEND_DIR="$SCRIPT_DIR/../frontend"
PORT=4173
if [[ "$APP" == "admin" ]]; then
  PORT=4174
fi

cd "$FRONTEND_DIR"
INDEX_FILE="$APP/build/index.html"
if [[ ! -s "$INDEX_FILE" ]]; then
  echo "Expected nonempty build artifact at $INDEX_FILE." >&2
  exit 1
fi

asset_paths=$(grep -Eo '(src|href)="/assets/[^" ]+"' "$INDEX_FILE" | cut -d '"' -f 2 || true)
if [[ -z "$asset_paths" ]]; then
  echo "No root-relative /assets references found in $INDEX_FILE." >&2
  exit 1
fi

FRONTEND_APP="$APP" ./node_modules/.bin/vite preview \
  --config vite.config.ts \
  --host 127.0.0.1 \
  --port "$PORT" \
  --strictPort >"/tmp/frontend-vite-preview-$APP.log" 2>&1 &
preview_pid=$!
trap 'kill "$preview_pid" 2>/dev/null || true' EXIT

base_url="http://127.0.0.1:$PORT"
ready=false
for _ in $(seq 1 40); do
  if curl --silent --fail "$base_url/" >/dev/null; then
    ready=true
    break
  fi
  sleep 0.25
done

if [[ "$ready" != true ]]; then
  cat "/tmp/frontend-vite-preview-$APP.log" >&2
  echo "Vite preview did not start for $APP." >&2
  exit 1
fi

curl --silent --show-error --fail "$base_url/" > /tmp/frontend-preview-root.html
if ! cmp -s "$INDEX_FILE" /tmp/frontend-preview-root.html; then
  echo "Root request did not return $INDEX_FILE." >&2
  exit 1
fi

route_path="/reset"
curl --silent --show-error --fail "$base_url$route_path" > /tmp/frontend-preview-route.html
if ! cmp -s "$INDEX_FILE" /tmp/frontend-preview-route.html; then
  echo "Direct route $route_path did not return the app index.html." >&2
  exit 1
fi

while IFS= read -r asset_path; do
  [[ -z "$asset_path" ]] && continue
  curl --silent --show-error --fail "$base_url$asset_path" >/dev/null
done <<< "$asset_paths"

missing_asset_status=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  --header 'Accept: application/javascript' \
  "$base_url/assets/does-not-exist.js")
if [[ "$missing_asset_status" != 404 ]]; then
  echo "Expected a missing asset to return 404, received $missing_asset_status." >&2
  exit 1
fi

if ! grep -q 'favicon' "$INDEX_FILE" || ! grep -q 'manifest' "$INDEX_FILE"; then
  echo "Expected favicon and manifest references in $INDEX_FILE." >&2
  exit 1
fi

echo "$APP build artifact, root assets, /reset route, favicon, manifest, and missing asset response verified."
