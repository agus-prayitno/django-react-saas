#!/bin/sh

# Server lint, format and type checks. Runs on the host with uv and needs no database.
# The server tests still run in the API container:
#   docker compose -f docker-compose.server.yml exec api uv run python app/manage.py test --settings=api.tests.settings --noinput api users interaction

set -e

REPO_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

cd "$REPO_ROOT/server"

uv sync --locked
uv run ruff check app
uv run ruff format --check app
# Known errors live in pyrefly-baseline.json, so only new type errors fail the script.
# After fixing some, refresh it with: uv run pyrefly check --baseline=pyrefly-baseline.json --update-baseline
uv run pyrefly check --baseline=pyrefly-baseline.json --min-severity error
