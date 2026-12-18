FROM ghcr.io/astral-sh/uv:0.9.26 AS uv
FROM python:3.14.2-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app/server
RUN apt-get update \
    && apt-get install --no-install-recommends -y gettext \
    && rm -rf /var/lib/apt/lists/*
COPY --from=uv /uv /uvx /bin/
COPY server/pyproject.toml server/uv.lock ./
RUN uv sync --locked --no-dev
COPY server/app ./app
RUN set -eu; \
    found=0; \
    for catalog in app/locale/*/LC_MESSAGES/*.po; do \
        [ -f "$catalog" ] || continue; \
        found=1; \
        msgfmt --check -o "${catalog%.po}.mo" "$catalog"; \
    done; \
    [ "$found" -eq 1 ]
RUN uv run --no-sync python app/verify_dashboard_catalogs.py
RUN mkdir -p /app/media

EXPOSE 8000
CMD ["uv", "run", "--no-sync", "gunicorn", "--chdir", "/app/server/app", "o3.wsgi:application", "--bind", "0.0.0.0:8000"]

# Test image: the runtime stage plus dev dependencies. Opt in with `--target test`.
FROM runtime AS test
RUN uv sync --locked
COPY server/.coveragerc server/run-tests.sh ./
CMD ["sh", "run-tests.sh"]

# Keep this last, so a build with no --target still yields the lean runtime image.
FROM runtime
