# Team Sessions Demo Server

The server environment uses CPython 3.14.2 and uv. From this directory, `uv sync` creates or updates `.venv` from `pyproject.toml` and `uv.lock`.

For the complete local server stack, use the repository root:

```bash
docker compose -f docker-compose.server.yml up --build
```

This starts PostgreSQL, RabbitMQ, the migration and role initialization job, the Django API, and a Celery worker. Uploaded media and PostgreSQL data use named volumes. Copy the root `.env.example` to `.env` to override local defaults.

To run server checks inside the API container:

```bash
docker compose -f docker-compose.server.yml exec api uv run python app/manage.py check
docker compose -f docker-compose.server.yml exec api uv run python app/manage.py test --settings=api.tests.settings --noinput api users interaction
```
