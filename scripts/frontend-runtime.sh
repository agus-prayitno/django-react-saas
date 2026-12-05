#!/bin/sh

EXPECTED_NODE_VERSION=24.22.2
EXPECTED_NPM_VERSION=11.19.1

verify_frontend_runtime() {
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    echo "Node.js and npm are required for frontend verification and release." >&2
    return 1
  fi

  actual_node_version=$(node --version | sed 's/^v//')
  actual_npm_version=$(npm --version)

  if [ "$actual_node_version" != "$EXPECTED_NODE_VERSION" ]; then
    echo "Expected Node.js $EXPECTED_NODE_VERSION, found $actual_node_version." >&2
    return 1
  fi

  if [ "$actual_npm_version" != "$EXPECTED_NPM_VERSION" ]; then
    echo "Expected npm $EXPECTED_NPM_VERSION, found $actual_npm_version." >&2
    return 1
  fi

  return 0
}
