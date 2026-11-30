import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'site');
mkdirSync(out, { recursive: true });

for (const f of readdirSync(join(here, 'pages')).sort()) {
  if (!f.endsWith('.mjs')) continue;
  const mod = await import('./pages/' + f);
  const pages = Array.isArray(mod.default) ? mod.default : [mod.default];
  for (const p of pages) {
    mkdirSync(dirname(join(out, p.file)), { recursive: true });
    writeFileSync(join(out, p.file), p.html);
    console.log('wrote site/' + p.file);
  }
}
