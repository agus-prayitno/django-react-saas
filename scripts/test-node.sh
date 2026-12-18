#!/bin/sh

set -e

REPO_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SCRIPT_DIR="$REPO_ROOT/scripts"
. "$SCRIPT_DIR/frontend-runtime.sh"
verify_frontend_runtime

cd "$REPO_ROOT/frontend"

npm ci
npm test -- --runInBand
npm run lint
npm run prettify-check
npm run type-check
npm run build:client
bash "$SCRIPT_DIR/verify-frontend-build.sh" client
npm run build:admin
bash "$SCRIPT_DIR/verify-frontend-build.sh" admin
# Checks the built bundles, so it must run after both builds.
npm run verify:browsers
