/**
 * The Vercel build must not ship pre-rendered HTML.
 *
 * On Vercel every page is rendered per request by api/ssr.ts. Vercel serves a
 * matching static file *before* it applies a rewrite, so any index.html left in
 * dist/ would shadow the renderer and the visitor would get that stale copy
 * instead — for the home page that meant the bare client shell.
 *
 * dist/dashboard/ is a separate hand-written app with its own documents, so it
 * is kept exactly as it is.
 */
import { readdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = 'dist';
const keep = new Set(['dashboard']);
let removed = 0;

function walk(dir, top) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path, top ?? name);
      continue;
    }
    const isDocument = name === 'index.html' || name === '404.html';
    if (!isDocument) continue;
    if (top !== undefined && keep.has(top)) continue;
    rmSync(path, { force: true });
    removed += 1;
  }
}

if (existsSync(root)) walk(root, undefined);
console.log(`prune: removed ${removed} pre-rendered document(s) — every page is rendered by api/ssr on this host`);
