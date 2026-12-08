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

Deploy after step 2, so the role exists. Then, once Rustrak runs (step 4),
add each app's DSN:

```sh
API_SENTRY_DSN=https://<key>@<rustrak host>/<api project id>
WORKER_SENTRY_DSN=https://<key>@<rustrak host>/<worker project id>
WEB_SENTRY_DSN=https://<key>@<rustrak host>/<web project id>
PUBLIC_SENTRY_DSN=<the same as WEB_SENTRY_DSN>
```

### 4. Rustrak from dokploy's template

Create a compose service from the **Rustrak (Full Stack)** template, then
edit its compose file:

- **Delete the `postgres` service**, its `postgres_data` volume and the
  `depends_on` on it: Rustrak uses the environment's Postgres.
- **Delete the `rustrak-ui` service.** Since Rustrak 0.15 the server serves
  the dashboard itself; put the domain on `rustrak-server` port 8080 and drop
  `RUSTRAK_API_URL`.
- **Pin the image**: `rustrak/rustrak-server:v0.38.1-postgres` (the
  template's `:postgres` floats).
- **Environment** of `rustrak-server`:

  ```yaml
  - DATABASE_URL=postgres://${RUSTRAK_DB_USER}:${RUSTRAK_DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}
  - PUBLIC_URL=https://<rustrak host>
  - RUSTRAK_TELEMETRY=off
  - DATABASE_MAX_CONNECTIONS=10 # it shares the app's Postgres
  ```

  plus a volume for uploaded source maps, `rustrak_data:/data`. Keep the
  template's `SSL_PROXY=true`, `SESSION_SECRET_KEY` and `CREATE_SUPERUSER`.
- In the service's Environment, reference the environment's variables:
  `DB_HOST=${{environment.DB_HOST}}`, likewise `DB_PORT`, `DB_NAME`,
  `RUSTRAK_DB_USER` and `RUSTRAK_DB_PASSWORD`.

Deploy, sign in, create the projects `api`, `worker` and `web`, and copy
their DSNs into the app (step 3).

### Things to know

- **Backups.** Dokploy's Postgres backups now include error data, so they
  grow with it, and restoring the app database also restores Rustrak to that
  point. Uploaded source maps are on Rustrak's `/data` volume.
- **Load.** Rustrak shares the database's CPU, disk and connections, capped
  at `DATABASE_MAX_CONNECTIONS`. Its maintenance only locks its own tables.
- **One instance.** Rustrak expects to be the only process on its tables:
  keep it at one replica.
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
