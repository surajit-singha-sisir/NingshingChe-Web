import type { IncomingMessage, ServerResponse } from 'node:http';
import { readEnv } from '../src/server/env.js';
import { readJsonBody } from '../src/server/body.js';
import { ApiError } from '../src/server/errors.js';
import { handle } from '../src/server/router.js';

/**
 * The single Vercel function. Every /api/* request lands here and is dispatched
 * by src/server/router.ts, which is plain TypeScript with no framework — so the
 * same code runs under Vercel, under the Vite dev server, and in the unit tests.
 *
 * The file is named router.ts rather than [...path].ts on purpose: a bracketed
 * catch-all is a glob character class in the `functions` config, and on Vercel
 * it only ever matched a single segment — /api/health reached the function but
 * /api/public/home 404'd at the edge. vercel.json therefore rewrites
 * /api/(.*) to /api/router?__path=/$1, and the original path is read back from
 * that query parameter. `path` is what the dispatcher matches, so a rewritten
 * request looks exactly like a direct one.
 */
function requestedPath(url: URL): string {
  const rewritten = url.searchParams.get('__path');
  if (rewritten === null) return url.pathname;
  const suffix = rewritten === '' || rewritten.startsWith('/') ? rewritten : `/${rewritten}`;
  return `/api${suffix}`;
}
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || '/', 'http://localhost');
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded) ? forwarded[0] : (forwarded || '').split(',')[0].trim();

  // Query parameters, minus the rewrite's own bookkeeping. Vercel keeps the
  // original query string when it rewrites, so `?category=…` still arrives.
  const query = Object.fromEntries(url.searchParams.entries());
  delete query.__path;

  let body: unknown;
  try {
    body = ['POST', 'PATCH', 'PUT'].includes((req.method || 'GET').toUpperCase())
      ? await readJsonBody(req)
      : undefined;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    res.statusCode = error.status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(error.toJSON()));
    return;
  }

  const result = await handle(
    {
      method: (req.method || 'GET').toUpperCase(),
      path: requestedPath(url),
      query,
      body,
      headers: req.headers as Record<string, string | undefined>,
      ip,
    },
    readEnv()
  );

  res.statusCode = result.status;
  for (const [key, value] of Object.entries(result.headers || {})) res.setHeader(key, value);
  res.end(result.body === null ? '' : JSON.stringify(result.body));
}
