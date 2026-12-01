# Landing site (poppynz.com)

The marketing site in English and French: SvelteKit with `adapter-static`, so `bun run build`
prerenders every page in both languages to `build/`, which Caddy serves (`Caddyfile`,
`Dockerfile`, the `landing` service in `compose.dokploy.yml`).

```sh
bun run dev      # http://localhost:5173
bun run build    # build/ — static HTML, plus .br/.gz copies
bun run preview  # serves build/ (without the Caddy rules)
bun run check    # svelte-check
bun run test     # vitest
```

## Languages

- English is at the root, French under `/fr` with French slugs: `/for-families` ↔
  `/fr/pour-les-familles`, `/blog/hourly-rate` ↔ `/fr/blogue/fixer-son-tarif-horaire`. The map
  lives in `src/lib/site.ts`; it also builds Paraglide's `urlPatterns` (see `vite.config.ts`).
- Routes exist only under their English path. Paraglide's `reroute` hook (`src/hooks.ts`)
  renders a French URL with the English route, and `getLocale()` (via `lang()` / `pick()` in
  `src/lib/i18n.ts`) reads the language from the URL.
- Page copy is in typed modules under `src/lib/content/` holding both languages (`{ en, fr }`).
  Article bodies are `src/lib/content/blog/<post>.<lang>.html`. Short interface strings (contact
  dialog, 404 page, language switch) are Paraglide messages in `messages/{en,fr}.json`.
- Adding a page: add it to `PAGES` in `src/lib/site.ts` (both slugs), create the route under its
  English path, and put its copy in a content module. Adding an article: add its key and slugs to
  `src/lib/content/blog-slugs.ts`, its metadata to `blog.ts` and its two bodies.

## Caddy

- `/app` and `/app/...` redirect to `app.<host>/...`, so links into the app (`APP` in
  `site.ts`) work on every environment from one build.
- `www.<host>` redirects to `<host>`; `/x/` to `/x`; `/x` serves `x.html`.
- A visit to `/` that does not come from another page of the site goes to `/fr` when the
  `lang` cookie says `fr`, or when there is no cookie and the browser's first language is
  French. Every page sets `lang` to its own language, so the last language read wins.
- Missing pages get `404.html`, or `fr/404.html` under `/fr`.
