# syntax=docker/dockerfile:1
# The landing site: SvelteKit prerendered to static files (adapter-static), served by Caddy.
# Build context is the repo root:
#   docker build -f apps/landing/Dockerfile .

ARG BUN_VERSION=1.3.14

FROM oven/bun:${BUN_VERSION}-alpine AS bun

# Bun installs the dependencies; Node runs the vite build and the prerender, which died with
# SIGILL under Bun on the Dokploy host.
FROM node:24-alpine AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /usr/src/app
# The lockfile covers every workspace, so --frozen-lockfile needs all their manifests;
# --filter then installs only the landing app's dependencies.
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/docs/package.json apps/docs/
COPY apps/landing/package.json apps/landing/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/billing/package.json packages/billing/
COPY packages/calendar/package.json packages/calendar/
COPY packages/credibled/package.json packages/credibled/
COPY packages/db/package.json packages/db/
COPY packages/env/package.json packages/env/
COPY packages/eslint-config/package.json packages/eslint-config/
COPY packages/google/package.json packages/google/
COPY packages/mail/package.json packages/mail/
COPY packages/notify/package.json packages/notify/
COPY packages/objs/package.json packages/objs/
COPY packages/observability/package.json packages/observability/
COPY packages/onboarding/package.json packages/onboarding/
COPY packages/points/package.json packages/points/
COPY packages/payments/package.json packages/payments/
COPY packages/queue/package.json packages/queue/
COPY packages/seeder/package.json packages/seeder/
COPY packages/typescript-config/package.json packages/typescript-config/
COPY packages/typesense/package.json packages/typesense/
COPY packages/ui/package.json packages/ui/
RUN bun install --frozen-lockfile --filter landing
COPY apps/landing apps/landing
WORKDIR /usr/src/app/apps/landing
# The fees the copy quotes and the origin share links use are fixed at build time, from the same
# variables the api runs with (src/lib/policy-env.ts; compose.dokploy.yml passes them). Unset or
# empty means the default; a malformed value fails the build.
ARG CONTRACT_FAMILY_COMMISSION_BPS=
ARG CONTRACT_PROVIDER_COMMISSION_BPS=
ARG CONTRACT_MAJORDOMO_COMMISSION_BPS=
ARG CONTRACT_RESPITE_FAMILY_COMMISSION_BPS=
ARG SITE_ORIGIN=
RUN CONTRACT_FAMILY_COMMISSION_BPS="$CONTRACT_FAMILY_COMMISSION_BPS" \
    CONTRACT_PROVIDER_COMMISSION_BPS="$CONTRACT_PROVIDER_COMMISSION_BPS" \
    CONTRACT_MAJORDOMO_COMMISSION_BPS="$CONTRACT_MAJORDOMO_COMMISSION_BPS" \
    CONTRACT_RESPITE_FAMILY_COMMISSION_BPS="$CONTRACT_RESPITE_FAMILY_COMMISSION_BPS" \
    SITE_ORIGIN="$SITE_ORIGIN" \
    npx --no-install vite build

FROM caddy:2-alpine
COPY apps/landing/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /usr/src/app/apps/landing/build /srv
EXPOSE 80
