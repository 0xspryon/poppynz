import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { policyFromEnv } from './src/lib/policy-env.ts';
import { allUrls, urlPatterns } from './src/lib/site.ts';

export default defineConfig({
	// The fees the copy quotes and this build's origin, fixed at build time from the same
	// variables the api reads (src/lib/policy-env.ts). A malformed value fails the build.
	define: { __LANDING_POLICY__: JSON.stringify(policyFromEnv(process.env)) },
	server: {
		// Honour the port the preview tooling assigns.
		port: process.env.PORT ? Number(process.env.PORT) : undefined
	},
	plugins: [
		// In production Caddy redirects /app/... to app.<host>. The dev server has no Caddy,
		// so do the same here: Sign in and Get started would otherwise 404 in local previews.
		{
			name: 'dev-app-redirect',
			configureServer(server) {
				server.middlewares.use((req, res, next) => {
					const url = req.url ?? '';
					if (url !== '/app' && !url.startsWith('/app/')) return next();
					const target = process.env.APP_ORIGIN ?? 'https://app.poppynz.com';
					res.statusCode = 302;
					res.setHeader('Location', target + (url.slice('/app'.length) || '/'));
					res.end();
				});
			}
		},
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// A fully static site: every page in both languages is prerendered to build/, which
			// Caddy serves (see Caddyfile). /for-families becomes for-families.html.
			adapter: adapter({ precompress: true }),
			// Absolute /_app/... URLs: Caddy serves 404.html at whatever path was missing.
			paths: { relative: false },
			prerender: {
				// The crawler would find most French pages through the language switch, but listing
				// every URL means a page nothing links to is still built.
				entries: ['*', ...allUrls()],
				// /app/... is Caddy's redirect to app.<host>, not a page of this site.
				handleHttpError: ({ path, message }) => {
					if (path === '/app' || path.startsWith('/app/')) return;
					throw new Error(message);
				}
			}
		}),

		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			// The locale comes from the URL only (/fr/... is French, everything else English).
			// First-visit language detection is a Caddy redirect, since the site is static.
			strategy: ['url', 'baseLocale'],
			urlPatterns: urlPatterns(),
			trailingSlash: 'never',
			emitTsDeclarations: true
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
