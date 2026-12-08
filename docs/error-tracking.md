# Database roles and error tracking (Rustrak)

Each environment's Postgres holds two services' data, each under a login role
of its own that owns its schemas:

| Role      | Owns                       | Used by                                |
| --------- | -------------------------- | -------------------------------------- |
| `api`     | `app_db`, `drizzle_app_db` | api, worker, migrations, seeds         |
| `rustrak` | `rustrak`                  | Rustrak, the error tracker (see below) |

Neither can read the other's schemas, and neither can create anything in
`public` (each role's `search_path` is its own first schema). The image's
admin user (`POSTGRES_USER`) stays the superuser for backups and
maintenance; no app connects as it.

[Rustrak](https://github.com/rustrak/rustrak) is a self-hosted error tracker
that takes events and logs from the standard Sentry SDKs: an app sends to it
by pointing its Sentry DSN at it. Each environment (dev, staging, production)
runs its own Rustrak. Rustrak creates and migrates its tables itself when it
starts.

## The roles: created by Postgres itself

`scripts/postgres/start.sh` is the entrypoint of the app's Postgres in every
environment. It runs the official image's entrypoint unchanged and, as soon
as the server answers, sets up each role, on every start, whether the app,
Rustrak or neither has run yet:

- creates the role if missing, and (re)sets its password, so changing a
  password and restarting Postgres rotates it (then update the connection
  strings);
- `rustrak`: creates its schema;
- `api`: grants it CREATE on the database instead, because the app's first
  migration creates `app_db` itself (a plain `CREATE SCHEMA`);
- hands each role its schemas and everything in them that another role
  owns (tables, sequences, views, types, functions). This is how a database
  whose tables the admin user created, as staging's and production's were
  before the `api` role existed, moves over on its first start with
  `API_DB_PASSWORD` set. On later starts there is nothing to hand over and
  nothing is altered;
- sets each role's `search_path` to its first schema.

Env on the Postgres service: `API_DB_PASSWORD` and `RUSTRAK_DB_PASSWORD`
(either unset: that role is skipped), optionally `API_DB_ROLE`,
`API_DB_SCHEMAS`, `RUSTRAK_DB_ROLE`, `RUSTRAK_DB_SCHEMA`. If its statements
fail it logs why (`start.sh: …` in Postgres's log) and Postgres keeps
running.

The `btree_gist` extension stays where it is (`public` on databases created
before this; a fresh database made by the `api` role gets it in `app_db`).
Its operator classes are found by type, not by `search_path`, so the
exclusion constraints work either way.

## The SDKs in the apps

- **api, worker** (`@repo/observability`, `@sentry/bun`): `src/instrument.ts`
  starts it first thing. The api reports every request answered with a 5xx
  (`apps/api/src/lib/error-reporting.ts`: the failure of the Effect program
  behind the response, or the thrown error) and the signup hook's and the
  search-reconcile scheduling's swallowed failures; the worker reports
  failed jobs and failed boot steps.
- **web** (`@sentry/sveltekit`): `hooks.server.ts` and `hooks.client.ts`
  (options in `src/lib/error-tracking.ts`): unexpected errors in load
  functions, endpoints and the browser.
- **Logs**: `console.*` calls, which include Effect's default logger, are
  forwarded as Sentry logs (every level on the servers, warnings and errors
  from browsers) and still go to stdout.
- **No personal data**: request bodies, headers, cookies, query strings and
  user info are not collected.
- Off without a DSN: `SENTRY_DSN` (servers), `PUBLIC_SENTRY_DSN` (browser).
  `ENVIRONMENT` names the environment, `SENTRY_RELEASE` the release (see the
  end of this page).

### Disabled until Bun 1.4.6: framework integrations and tracing

The Sentry Bun SDK's framework integrations (Express, Hono, Fastify, Hapi,
Koa, Nitro, McpServer) hook into those libraries through diagnostics
channels, which the SDK can only inject when the app starts with
`bun --preload @sentry/bun/import` on **Bun 1.4.6 or later**. The images run
Bun 1.3.14, and the newest stable release (2026-12-08) is 1.4.5, where the
preload injects nothing (checked: it works on the 1.4.6 canary). Without the
injection the SDK prints `[Sentry] No diagnostics-channel injection
detected …` at every start, so `@repo/observability` leaves those
integrations out for now (`channelIntegrations` in
`packages/observability/src/index.ts`).

What that costs, until then: no tracing spans for Hono (api) and Express
(the worker's health and queue UI server) requests, and no automatic
framework error capture. Errors are still reported: the api reports every
5xx itself (`apps/api/src/lib/error-reporting.ts`) and the worker its failed
jobs and boot steps; uncaught exceptions, unhandled rejections and console
logs are captured as before.

**Once Bun 1.4.6 is released**, turn them back on:

1. Bump Bun everywhere it is pinned: `BUN_VERSION` in
   `apps/api/Dockerfile.production`, `apps/worker/Dockerfile.production`,
   `apps/web/Dockerfile.production`, `apps/landing/Dockerfile`,
   `Dockerfile.migrations.production`, `Dockerfile.seeds.production`; the
   `FROM` of `apps/api/Dockerfile.dev` and `Dockerfile.migrations.dev`;
   `packageManager` and `@types/bun` in the root `package.json`.
2. Add `@sentry/bun` (same version as `@repo/observability`'s) to
   `apps/api` and `apps/worker`: the preload resolves it from the app's own
   dependencies.
3. Start both with the preload: `bun --preload @sentry/bun/import run
src/index.ts` in the production Dockerfiles' `CMD`, and the same in their
   `dev` scripts.
4. Delete `channelIntegrations` and its filter from
   `packages/observability/src/index.ts`, and the "not Hono/Express"
   assertions in its test.
5. Check: no `[Sentry] No diagnostics-channel injection` line when the api
   or worker starts.

## Dev

`compose.yml` runs `postgres` through `start.sh` (`API_DB_PASSWORD` defaults
to `api`, `RUSTRAK_DB_PASSWORD` to `rustrak`) and adds a `rustrak` service.
The `postgres` healthcheck waits for both roles, so nothing races them. The
dev apps may keep connecting as the admin user: the next Postgres start hands
whatever they create in `app_db` to `api`.

Rustrak is on <http://localhost:8080> (`RUSTRAK_PORT`); sign in as
`admin@poppynz.com` / `poppynz-dev` (`RUSTRAK_SUPERUSER`, `email:password`),
create a project and copy its DSN. The DSN carries `localhost:8080`, which is
right for the browser (`PUBLIC_SENTRY_DSN` in `apps/web/.env`). The `api` and
`worker` containers reach Rustrak as `rustrak:8080`, so change the host in
the DSN you give them (`SENTRY_DSN` in their `.env`).

## Staging and production

Once per environment.

### 1. Environment variables (dokploy › the environment › Environment)

Every role connects to the same host, port and database; only user and
password differ. They are environment-level variables, which the services
reference as `${{environment.NAME}}`:

```sh
DB_HOST=<the Postgres service's App Name, e.g. poppynz-staging-postgres-ped2nb>
DB_PORT=5432
DB_NAME=<the database, e.g. poppynz_staging>
API_DB_USER=api
API_DB_PASSWORD=<openssl rand -hex 24>
RUSTRAK_DB_USER=rustrak
RUSTRAK_DB_PASSWORD=<openssl rand -hex 24>
# Rustrak's host and its projects' DSN keys (declared in its rustrak.toml,
# step 4, so the DSNs are fixed before it ever starts)
RUSTRAK_HOST=<e.g. errors.staging.poppynz.com>
SENTRY_KEY_API=<openssl rand -hex 16>
SENTRY_KEY_WORKER=<openssl rand -hex 16>
SENTRY_KEY_WEB=<openssl rand -hex 16>
```

The App Name resolves on `dokploy-network` (dokploy attaches every service
with a domain to it).

### 2. The Postgres database service

1. **Environment**:

   ```sh
   API_DB_PASSWORD=${{environment.API_DB_PASSWORD}}
   RUSTRAK_DB_PASSWORD=${{environment.RUSTRAK_DB_PASSWORD}}
   ```

2. **Advanced › Volumes**: a **File mount** at `/etc/poppynz/start.sh` with
   the contents of `scripts/postgres/start.sh`.
3. **Advanced**, the command override: Command `sh /etc/poppynz/start.sh`,
   Args `postgres`. (Command replaces the image's entrypoint and Args its
   command; `start.sh` hands `postgres` on to the official entrypoint.)
4. Redeploy the service (a short database restart). Its log shows
   `start.sh: api: role 'api' ready …` and the same for `rustrak`.

The file mount is a copy: when `start.sh` changes in the repo, paste it
again and redeploy.

### 3. The app (the compose service from this repo)

In its Environment, the database settings reference the environment's:

```sh
DB_HOST=${{environment.DB_HOST}}
DB_PORT=${{environment.DB_PORT}}
DB_NAME=${{environment.DB_NAME}}
DB_USER=${{environment.API_DB_USER}}
DB_PASS=${{environment.API_DB_PASSWORD}}
DATABASE_URL=postgres://${{environment.API_DB_USER}}:${{environment.API_DB_PASSWORD}}@${{environment.DB_HOST}}:${{environment.DB_PORT}}/${{environment.DB_NAME}}
```

and each app's DSN, of the projects step 4 declares:

```sh
API_SENTRY_DSN=https://${{environment.SENTRY_KEY_API}}@${{environment.RUSTRAK_HOST}}/1
WORKER_SENTRY_DSN=https://${{environment.SENTRY_KEY_WORKER}}@${{environment.RUSTRAK_HOST}}/2
WEB_SENTRY_DSN=https://${{environment.SENTRY_KEY_WEB}}@${{environment.RUSTRAK_HOST}}/3
PUBLIC_SENTRY_DSN=https://${{environment.SENTRY_KEY_WEB}}@${{environment.RUSTRAK_HOST}}/3
```

Deploy after step 2, so the role exists. Events sent before Rustrak is up
are lost, nothing else.

### 4. Rustrak from dokploy's template

Create a compose service from the **Rustrak (Full Stack)** template and
replace its compose file with the trimmed one below:

- **No `postgres` service** (and no `postgres_data` volume, no
  `depends_on`): Rustrak uses the environment's Postgres as `rustrak`.
- **No `rustrak-ui` service.** Since Rustrak 0.15 the server serves the
  dashboard itself; delete the UI's domain and put `RUSTRAK_HOST` on
  `rustrak-server`, port 8080, HTTPS (Let's Encrypt).
- **The image pinned**: the template's `:postgres` floats.
- **`rustrak.toml`** (Rustrak's bootstrap file, applied on every start)
  declares the projects with the keys from step 1, so their DSNs never
  change, and an API token for scripted checks.

```yaml
services:
  rustrak-server:
    image: rustrak/rustrak-server:v0.38.1-postgres
    restart: unless-stopped
    environment:
      - HOST=0.0.0.0
      - PORT=8080
      - RUST_LOG=info
      - SSL_PROXY=true
      - DATABASE_URL=postgres://${RUSTRAK_DB_USER}:${RUSTRAK_DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}
      - DATABASE_MAX_CONNECTIONS=10 # it shares the app's Postgres
      - SESSION_SECRET_KEY=${SESSION_SECRET_KEY}
      - CREATE_SUPERUSER=${CREATE_SUPERUSER}
      - PUBLIC_URL=https://${RUSTRAK_HOST}
      - RUSTRAK_TELEMETRY=off
      - RUSTRAK_CONFIG=/etc/rustrak/rustrak.toml
    configs:
      - source: rustrak_toml
        target: /etc/rustrak/rustrak.toml
    volumes:
      - rustrak_data:/data # uploaded source maps; events live in Postgres
    expose:
      - 8080
    stop_grace_period: 30s

configs:
  rustrak_toml:
    content: |
      [[bootstrap.projects]]
      id = 1
      name = "api"
      sentry_key = "${SENTRY_KEY_API}"
      platform = "bun"

      [[bootstrap.projects]]
      id = 2
      name = "worker"
      sentry_key = "${SENTRY_KEY_WORKER}"
      platform = "bun"

      [[bootstrap.projects]]
      id = 3
      name = "web"
      sentry_key = "${SENTRY_KEY_WEB}"
      platform = "javascript-sveltekit"

      [[bootstrap.tokens]]
      name = "automation"
      token = "${RUSTRAK_API_TOKEN}"

volumes:
  rustrak_data:
```

Its Environment keeps the template's generated `SESSION_SECRET_KEY` and
`CREATE_SUPERUSER` (`email:password` of the first owner, applied only to an
empty install; sign in with it), adds `RUSTRAK_API_TOKEN=<openssl rand -hex
20>` (`Authorization: Bearer …` on Rustrak's API), and references the
environment's `DB_HOST`, `DB_PORT`, `DB_NAME`, `RUSTRAK_DB_USER`,
`RUSTRAK_DB_PASSWORD`, `RUSTRAK_HOST` and `SENTRY_KEY_*`
(`DB_HOST=${{environment.DB_HOST}}` and so on).

### Things to know

- **Backups.** Dokploy's Postgres backups now include error data, so they
  grow with it, and restoring the app database also restores Rustrak to that
  point. Uploaded source maps are on Rustrak's `/data` volume.
- **Load.** Rustrak shares the database's CPU, disk and connections, capped
  at `DATABASE_MAX_CONNECTIONS`. Its maintenance only locks its own tables.
- **One instance.** Rustrak expects to be the only process on its tables:
  keep it at one replica.
- **Projects.** Add one in `rustrak.toml` (a new id and key) rather than in
  the dashboard, so its DSN is fixed too. Removing one from the file keeps
  its data.
- **Upgrades.** Bump the pinned tag in `compose.yml` and in each dokploy
  Rustrak service together, after reading Rustrak's changelog; its
  migrations run on start-up.

## Release (commit hash) in app images

Dokploy writes no commit hash into a compose build's environment (checked
against Dokploy v0.30.10: the hash only labels the deployment in its UI), but
it clones the repo with `git clone --depth 1` and leaves `.git` in place.
`.dockerignore` keeps `.git` out of the build context, so
`compose.dokploy.yml` hands it to the api, worker and web builds as a
separate build context, `gitmeta`. Each Dockerfile's `release` stage reads
`HEAD` from it into `/etc/release` (`unknown` if it can't).

At start-up the image exports `SENTRY_RELEASE` from that file unless the
environment already sets it; the Sentry SDKs read it. The web image also
exports it, and `ENVIRONMENT`, as `PUBLIC_SENTRY_RELEASE` and
`PUBLIC_SENTRY_ENVIRONMENT` for the browser SDK. Its build stage has the
file too, for uploading source maps under the same release later.

Building a production image by hand needs the context too:

```sh
docker build -f apps/api/Dockerfile.production --build-context gitmeta=.git .
```

In a worktree `.git` is a file, not a directory, so point `gitmeta` at a
plain clone's `.git` there, or at any directory to build with the release
`unknown`.
