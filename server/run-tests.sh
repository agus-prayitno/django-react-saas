#!/bin/sh

# The one server test command, used locally and in CI. Runs in /app/server inside the test image.
# Always writes the coverage reports, then exits with the test result.

set -u

mkdir -p reports

uv run --no-sync coverage run app/manage.py test --settings=api.tests.settings --noinput api users interaction
status=$?

# A compact table for the CI summary: the shared .coveragerc lists every uncovered line, so drop that here.
grep -v '^show_missing' .coveragerc > reports/coveragerc.summary
uv run --no-sync coverage report --rcfile=reports/coveragerc.summary --format=markdown --skip-covered > reports/server-coverage.md
uv run --no-sync coverage html -d reports/server-coverage

exit "$status"
