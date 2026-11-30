# Poppynz landing page

Static marketing site for poppynz.com, implemented in plain HTML, CSS and JavaScript
from the mockups in `design/` and served by Caddy.

## Layout

- `site/` — the deployable static site (HTML pages, `css/site.css`, `js/site.js`, `assets/`).
- `build/` — a zero-dependency Node script that generates `site/*.html` from page templates
  (`build/pages/*.mjs`) plus the shared header, footer and photo/video helpers (`build/lib.mjs`).
  Legal pages are generated from `build/legal-content.mjs` (copied from `design/legal-content.js`).
- `Caddyfile`, `Dockerfile` — Caddy serving `site/` on port 80 with clean URLs
  (`/for-families` → `for-families.html`), a 404 page and cache headers.
- `design/` — the source mockups (the `.dc.html` files render in a browser when served over HTTP).

## Edit and rebuild

```bash
node build/build.mjs
```

Edit the page templates in `build/pages/`, not the generated files in `site/`.

## Run locally

With Docker:

```bash
docker build -t poppynz-landing . && docker run --rm -p 8080:80 poppynz-landing
```

Or with a local Caddy binary, pointing `root` at `./site` in a copy of the Caddyfile.

## Deploy (Dokploy, no git remote)

The site is deployed on https://cloud.bewified.com under the project `poppynz-landing-page`
as an application with the **Drop** source type: a zip of `Dockerfile`, `Caddyfile` and `site/`
is uploaded and built on the server.

```bash
./deploy.sh
```

`deploy.sh` rebuilds the pages, zips the deployable files and posts them to the Dokploy API
(`application.dropDeployment`) using the API key from `.mcp.json`. The domain
`landing.staging.poppynz.com` (HTTPS via Let's Encrypt) is attached to the application in Dokploy;
DNS must point an A record for that host at the Dokploy server.
