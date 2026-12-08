#!/bin/sh
# Entrypoint for the app's Postgres (dev compose.yml and the dokploy database
# service of staging and production). It starts the official image's
# entrypoint unchanged and, once the server answers, makes sure each
# service's login role and schemas exist (docs/error-tracking.md):
#
#   api      the app (api, worker, migrations, seeds): owns app_db, where the
#            app's tables live, and drizzle_app_db, drizzle's migration table
#   rustrak  the error tracker: owns the rustrak schema
#
# Doing it here, on every start, means they exist whichever service comes up
# first. Each role owns its schemas and everything in them (objects another
# role created there, e.g. the admin user before the api role existed, are
# handed over), sees only them on its search_path and nothing of the other's.
# The api's schemas are not created here: the app's first migration creates
# app_db (a plain CREATE SCHEMA), so the role only gets CREATE on the database
# and takes over the schemas once they exist.
#
# Run as: sh /path/to/start.sh postgres [server args...]
#
# Env (besides the image's POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB):
#   API_DB_PASSWORD      password of the api role. Unset: the api role is skipped.
#   API_DB_ROLE          default api
#   API_DB_SCHEMAS       schemas it owns, comma-separated; the first is its
#                        search_path (default app_db,drizzle_app_db)
#   RUSTRAK_DB_PASSWORD  password of the rustrak role. Unset: Rustrak is skipped.
#   RUSTRAK_DB_ROLE      default rustrak
#   RUSTRAK_DB_SCHEMA    default rustrak
#
# Changing a password and restarting Postgres rotates it. A failure here is
# logged and never stops Postgres.
set -u

docker-entrypoint.sh "$@" &
pid=$!

# Postgres is not PID 1 any more: hand it the stop signals (TERM smart, INT
# fast, QUIT immediate shutdown).
trap 'kill -TERM "$pid" 2>/dev/null' TERM
trap 'kill -INT "$pid" 2>/dev/null' INT
trap 'kill -QUIT "$pid" 2>/dev/null' QUIT

log() { echo "start.sh: $*" >&2; }

# ensure_role <label> <role> <password> <schemas, comma-separated> <mode>
#   mode schema: create the schemas here
#   mode db:     CREATE on the database instead; the role creates them itself
ensure_role() {
  label=$1 role=$2 password=$3 schemas=$4 mode=$5
  db="${POSTGRES_DB:-${POSTGRES_USER:-postgres}}"
  err="/tmp/start-sh-$label.err"

  # A first start runs initdb and a temporary server before the real one, and
  # the database may not exist yet: retry until the statements go through.
  tries=0
  while kill -0 "$pid" 2>/dev/null; do
    # Over the local socket as the image's admin user.
    if PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -q -X -v ON_ERROR_STOP=1 \
      -h /var/run/postgresql -U "${POSTGRES_USER:-postgres}" -d "$db" \
      -v role="$role" -v password="$password" -v schemas="$schemas" \
      -v mode="$mode" \
      >/dev/null 2>"$err" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'role')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'role')
\gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'role', :'password')
\gexec
-- The app's migrations create its schemas (drizzle's CREATE SCHEMA IF NOT
-- EXISTS checks this privilege even when the schema exists) and extensions.
SELECT format('GRANT CREATE ON DATABASE %I TO %I', current_database(), :'role')
WHERE :'mode' = 'db'
\gexec
SELECT format('CREATE SCHEMA IF NOT EXISTS %I AUTHORIZATION %I', s, :'role')
FROM unnest(string_to_array(:'schemas', ',')) AS s
WHERE :'mode' = 'schema'
\gexec

-- Hand the schemas, and what is in them, to the role. Only what another role
-- owns, so a start with nothing to change alters nothing.
SELECT format('ALTER SCHEMA %I OWNER TO %I', n.nspname, :'role')
FROM pg_namespace n
WHERE n.nspname = ANY (string_to_array(:'schemas', ','))
  AND n.nspowner <> :'role'::regrole
\gexec
-- Tables (their indexes, constraints, triggers and owned sequences follow),
-- views and standalone sequences. Extension members stay with the extension.
SELECT format(
  'ALTER %s %I.%I OWNER TO %I',
  CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW'
    WHEN 'S' THEN 'SEQUENCE' WHEN 'f' THEN 'FOREIGN TABLE' ELSE 'TABLE' END,
  n.nspname, c.relname, :'role')
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = ANY (string_to_array(:'schemas', ','))
  AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
  AND c.relowner <> :'role'::regrole
  AND NOT EXISTS (
    SELECT FROM pg_depend d
    WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid
      AND (d.deptype = 'e' OR (c.relkind = 'S' AND d.deptype IN ('a', 'i')))
  )
\gexec
-- Enums, domains, ranges and standalone composite types (not the row types
-- of tables, nor array or multirange types, which follow their base type).
SELECT format(
  'ALTER %s %I.%I OWNER TO %I',
  CASE t.typtype WHEN 'd' THEN 'DOMAIN' ELSE 'TYPE' END,
  n.nspname, t.typname, :'role')
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
LEFT JOIN pg_class c ON c.oid = t.typrelid
WHERE n.nspname = ANY (string_to_array(:'schemas', ','))
  AND t.typowner <> :'role'::regrole
  AND t.typtype IN ('e', 'd', 'r', 'c')
  AND (t.typrelid = 0 OR c.relkind = 'c')
  AND NOT EXISTS (
    SELECT FROM pg_depend d
    WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e'
  )
\gexec
-- Functions (the app's trigger functions), procedures and aggregates.
SELECT format(
  'ALTER ROUTINE %I.%I(%s) OWNER TO %I',
  n.nspname, p.proname, pg_get_function_identity_arguments(p.oid), :'role')
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = ANY (string_to_array(:'schemas', ','))
  AND p.proowner <> :'role'::regrole
  AND NOT EXISTS (
    SELECT FROM pg_depend d
    WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
  )
\gexec

-- Only its first schema on the role's search_path (pg_catalog is always
-- searched), so whatever it creates unqualified lands there, never in public.
SELECT format(
  'ALTER ROLE %I IN DATABASE %I SET search_path = %I',
  :'role', current_database(), (string_to_array(:'schemas', ','))[1]
)
\gexec
SQL
    then
      log "$label: role '$role' ready, owning schema(s) '$schemas' in database '$db'"
      return 0
    fi
    tries=$((tries + 1))
    if [ "$tries" -ge 90 ]; then
      log "$label: gave up setting up role '$role': $(cat "$err")"
      return 0
    fi
    sleep 2
  done
}

if [ -n "${API_DB_PASSWORD:-}" ]; then
  ensure_role api "${API_DB_ROLE:-api}" "$API_DB_PASSWORD" \
    "${API_DB_SCHEMAS:-app_db,drizzle_app_db}" db
else
  log "API_DB_PASSWORD unset; not setting up the api role"
fi

if [ -n "${RUSTRAK_DB_PASSWORD:-}" ]; then
  ensure_role rustrak "${RUSTRAK_DB_ROLE:-rustrak}" "$RUSTRAK_DB_PASSWORD" \
    "${RUSTRAK_DB_SCHEMA:-rustrak}" schema
else
  log "RUSTRAK_DB_PASSWORD unset; not setting up Rustrak's role"
fi

# A trapped signal interrupts `wait` before Postgres has stopped: wait until
# it has, and exit with its status.
wait "$pid"
status=$?
while kill -0 "$pid" 2>/dev/null; do
  wait "$pid"
  status=$?
done
exit "$status"
