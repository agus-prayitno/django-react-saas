# Team Sessions Demo

Team Sessions Demo is a web application for managing team sessions and employee information. It includes separate React client and admin apps, a Django REST API, PostgreSQL for application data, and Celery with RabbitMQ for background work.

## Try the local browser demo

### Requirements

- Docker with the Docker Compose plugin
- Ports `1234`, `1235`, `18000`, `25434`, `25672`, and `25673` available on localhost

Start the isolated demo environment from the repository root:

```bash
bash scripts/frontend-e2e-env.sh up
```

Open the apps:

- Client: <http://localhost:1234>
- Admin: <http://localhost:1235>

Use these seeded, local test accounts:

| App | Email | Password |
|---|---|---|
| Client | `e2e-client@example.test` | `LocalOnly-Test-2468` |
| Admin | `e2e-admin@example.test` | `LocalOnly-Test-2468` |

These credentials are for this disposable local demo only. Do not use them outside the local test environment.

Stop the environment and keep its data:

```bash
bash scripts/frontend-e2e-env.sh down
```

Reset the demo database and seeded data:

```bash
bash scripts/frontend-e2e-env.sh reset
```

The demo runs under the separate Compose project `frontend-e2e`; its database and media volumes are isolated from the regular server stack.

## Develop locally

### Start the server

From the repository root, create a local environment file and start the server services:

```bash
cp .env.example .env
docker compose -f docker-compose.server.yml up --build
```

The API health endpoint is <http://localhost:8000/health/>. API documentation is available at <http://localhost:8000/swagger-docs/>. The stack includes PostgreSQL, RabbitMQ, the API, and the background worker. Add `--profile monitoring` to start Flower at <http://localhost:5555/>.

Stop the services with `docker compose -f docker-compose.server.yml down`. To also remove the local database and media volumes, run `docker compose -f docker-compose.server.yml down --volumes`.

### Start a frontend app

Frontend development uses Node.js `24.22.2` and npm `12.2.3`. Start the server stack first so the apps can reach the local API. Then, from `frontend/`, install the locked dependencies:

```bash
npm ci
```

Run the client and admin in separate terminals:

```bash
npm run start:client
```

```bash
npm run start:admin
```

The client runs at <http://localhost:1234> and the admin at <http://localhost:1235>.

## Test and build

Run the complete frontend runtime check from the repository root:

```bash
bash scripts/test-node.sh
```

It checks the pinned Node and npm versions, installs with `npm ci`, runs frontend tests, lint, formatting, type and browser compatibility checks, builds both apps, and verifies their local artifacts. The artifacts are written to `frontend/client/build` and `frontend/admin/build`. This workflow does not require AWS credentials or a cloud deployment target.

To run all server tests (the api, users and interaction apps), start the server stack and use:

```bash
docker compose -f docker-compose.server.yml exec api uv run python app/manage.py test --settings=api.tests.settings --noinput api users interaction
```

The frontend checks can also be run individually from `frontend/`:

```bash
npm test
npm run lint
npm run prettify-check
npm run type-check
npm run verify:browsers
```

## Configuration

The server reads local defaults from `.env.example`; copy it to `.env` to override them. Keep `.env` local and do not commit credentials. Frontend defaults are in `frontend/.env.development`, `frontend/.env.test`, `frontend/.env.staging`, and `frontend/.env.production`. Production values currently use example addresses and must be configured for any future hosting environment.

The supported local server setup is [`docker-compose.server.yml`](docker-compose.server.yml). The optional container publishing script requires an explicit `IMAGE_REGISTRY`; local builds and checks do not.
