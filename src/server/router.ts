import { login, logout, refresh, session } from './auth.js';
import { Db } from './db.js';
import { readEnv, assertConfigured, type Env } from './env.js';
import { ApiError, badRequest, forbidden, notFound, tooMany, unauthorized } from './errors.js';
import { bearerToken, verifyToken, type StaffClaims } from './jwt.js';
import { getArticle, getTopic, home, listArticles, listAuthors, listBooks, listComments, listForum, listGalleries, listIssues, listMusic, listVideos } from './content.js';
import { uploadImgbbImage } from './imgbb.js';
import {
  createStudioBook,
  deleteStudioBook,
  getStudioBook,
  listStudioBooks,
  updateStudioBook,
} from './books.js';
import {
  createStudioMusic,
  deleteStudioMusic,
  getStudioMusic,
  listStudioMusic,
  listStudioMusicOptions,
  updateStudioMusic,
} from './music.js';
import {
  clearStudioForumReactions,
  createStudioForumCategory,
  createStudioForumDiscussion,
  createStudioForumReply,
  deleteStudioForumCategory,
  deleteStudioForumDiscussion,
  deleteStudioForumReply,
  getStudioForumDiscussion,
  getStudioForumReply,
  listStudioForum,
  updateStudioForumCategory,
  updateStudioForumDiscussion,
  updateStudioForumReply,
} from './forum.js';
import {
  createStudioArticle,
  createStudioCategory,
  deleteStudioArticle,
  getStudioArticle,
  hasDashboardPermission,
  listStudioArticleOptions,
  listStudioArticles,
  listStudioCategories,
  listStudioTags,
  requireStudioSession,
  updateStudioArticle,
  updateStudioCategory,
  type StudioSession,
} from './studio.js';
import {
  deleteStudioUserArticle,
  getStudioUserArticle,
  listStudioUserArticles,
  updateStudioUserArticle,
} from './user-articles.js';
import {
  assertEditableTranslationLanguage,
  getStudioTranslationExport,
  getStudioTranslationPayload,
  writeStudioTranslation,
} from './translations.js';
import {
  createStudioWriter,
  deleteStudioWriter,
  getStudioWriter,
  listStudioWriters,
  updateStudioWriter,
} from './writers.js';

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
  headers: Record<string, string | undefined>;
  ip?: string;
}

export interface ApiResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

export interface Ctx {
  env: Env;
  db: Db;
  req: ApiRequest;
  claims?: StaffClaims;
  studio?: StudioSession;
}

interface Route {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  pattern: RegExp;
  auth?: boolean;
  studioAuth?: boolean;
  permission?: string;
  additionalPermissions?: string[];
  handler: (ctx: Ctx, params: string[]) => Promise<{ body: unknown; cache?: number }>;
}

const routes: Route[] = [
  {
    method: 'GET',
    pattern: /^\/api\/health$/,
    handler: async ({ env }) => ({
      body: {
        ok: true,
        // `configured` is about staff features: reads work with the publishable
        // key alone, while sign-in needs both secrets.
        configured: Boolean(env.serviceKey && env.jwtSecret),
        public_reads: Boolean(env.serviceKey || env.publicKey),
        env: env.nodeEnv,
      },
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/auth\/login$/,
    handler: async ({ env, db, req }) => {
      assertConfigured(env, 'both');
      const body = (req.body ?? {}) as Record<string, unknown>;
      return {
        body: await login(env, db, {
          username: body.username,
          password: body.password,
          remember: body.remember,
          userAgent: req.headers['user-agent'],
        }),
        cache: 0,
      };
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/auth\/me$/,
    auth: true,
    handler: async ({ db, claims }) => ({ body: await session(db, claims as StaffClaims), cache: 0 }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/auth\/refresh$/,
    auth: true,
    handler: async ({ env, db, claims }) => ({ body: await refresh(env, db, claims as StaffClaims), cache: 0 }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/auth\/logout$/,
    auth: true,
    handler: async ({ db, claims }) => ({ body: await logout(db, claims as StaffClaims), cache: 0 }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/translations$/,
    studioAuth: true,
    permission: 'settings',
    handler: async ({ db, studio }) => ({
      body: await getStudioTranslationPayload(db, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/translations\/export$/,
    studioAuth: true,
    permission: 'settings',
    handler: async ({ db, studio }) => ({
      // This handler reads app_language_files again. It does not accept rows
      // from the browser, so Export always reflects the latest stored files.
      body: await getStudioTranslationExport(db, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/translations\/import$/,
    studioAuth: true,
    permission: 'settings',
    handler: async ({ db, req, studio }) => ({
      body: await writeStudioTranslation(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/translations\/([^/]+)$/,
    studioAuth: true,
    permission: 'settings',
    handler: async ({ db, req, studio }, params) => {
      assertEditableTranslationLanguage(params[0]);
      return {
        body: await writeStudioTranslation(db, req.body, studio as StudioSession),
        cache: 0,
      };
    },
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/writers$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ db, studio }) => {
      const items = await listStudioWriters(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/writers$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioWriter(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/writers\/upload$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ env, req }) => ({ body: await uploadImgbbImage(env, req.body), cache: 0 }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/writers\/([^/]+)$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioWriter(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/writers\/([^/]+)$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioWriter(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/writers\/([^/]+)$/,
    studioAuth: true,
    permission: 'authors',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioWriter(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/books$/,
    studioAuth: true,
    permission: 'books',
    handler: async ({ db, studio }) => {
      const items = await listStudioBooks(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/books$/,
    studioAuth: true,
    permission: 'books',
    handler: async ({ db, env, req, studio }) => ({
      body: await createStudioBook(db, env, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/books\/([^/]+)$/,
    studioAuth: true,
    permission: 'books',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioBook(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/books\/([^/]+)$/,
    studioAuth: true,
    permission: 'books',
    handler: async ({ db, env, req, studio }, params) => ({
      body: await updateStudioBook(db, env, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/books\/([^/]+)$/,
    studioAuth: true,
    permission: 'books',
    handler: async ({ db, env, studio }, params) => ({
      body: await deleteStudioBook(db, env, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/music$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, studio }) => {
      const items = await listStudioMusic(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/music$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, env, req, studio }) => ({
      body: await createStudioMusic(db, env, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/music\/options$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, studio }) => ({
      body: await listStudioMusicOptions(db, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/music\/([^/]+)$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioMusic(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/music\/([^/]+)$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, env, req, studio }, params) => ({
      body: await updateStudioMusic(db, env, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/music\/([^/]+)$/,
    studioAuth: true,
    permission: 'music',
    handler: async ({ db, env, studio }, params) => ({
      body: await deleteStudioMusic(db, env, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/forum$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }) => ({
      body: await listStudioForum(db, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/forum\/categories$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioForumCategory(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/forum\/categories\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioForumCategory(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/forum\/categories\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioForumCategory(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/forum\/discussions$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioForumDiscussion(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/forum\/discussions\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioForumDiscussion(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/forum\/discussions\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioForumDiscussion(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/forum\/discussions\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioForumDiscussion(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/forum\/replies$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioForumReply(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/forum\/replies\/([^/]+)\/reactions$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await clearStudioForumReactions(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/forum\/replies\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioForumReply(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/forum\/replies\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioForumReply(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/forum\/replies\/([^/]+)$/,
    studioAuth: true,
    permission: 'forum',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioForumReply(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/user-articles$/,
    studioAuth: true,
    permission: 'submissions',
    handler: async ({ db, studio }) => {
      const items = await listStudioUserArticles(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/user-articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'submissions',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioUserArticle(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/user-articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'submissions',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioUserArticle(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/user-articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'submissions',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioUserArticle(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  {
    method: 'GET',
    pattern: /^\/api\/studio\/articles$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, studio }) => {
      const items = await listStudioArticles(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/articles$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioArticle(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/tags$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, studio }) => {
      const items = await listStudioTags(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/article-options$/,
    studioAuth: true,
    permission: 'blogs',
    additionalPermissions: ['submissions'],
    handler: async ({ db, studio }) => ({
      body: await listStudioArticleOptions(db, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/categories$/,
    studioAuth: true,
    permission: 'categories',
    handler: async ({ db, studio }) => {
      const items = await listStudioCategories(db, studio as StudioSession);
      return { body: { items, total: items.length }, cache: 0 };
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/categories$/,
    studioAuth: true,
    permission: 'categories',
    handler: async ({ db, req, studio }) => ({
      body: await createStudioCategory(db, req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/categories\/([^/]+)$/,
    studioAuth: true,
    permission: 'categories',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioCategory(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/studio\/uploads\/imgbb$/,
    studioAuth: true,
    permission: 'blogs',
    additionalPermissions: ['categories', 'books', 'music', 'forum'],
    handler: async ({ env, req }) => ({ body: await uploadImgbbImage(env, req.body), cache: 0 }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/studio\/articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, studio }, params) => ({
      body: await getStudioArticle(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/studio\/articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, req, studio }, params) => ({
      body: await updateStudioArticle(db, params[0], req.body, studio as StudioSession),
      cache: 0,
    }),
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/studio\/articles\/([^/]+)$/,
    studioAuth: true,
    permission: 'blogs',
    handler: async ({ db, studio }, params) => ({
      body: await deleteStudioArticle(db, params[0], studio as StudioSession),
      cache: 0,
    }),
  },

  { method: 'GET', pattern: /^\/api\/public\/home$/, handler: async ({ db }) => ({ body: await home(db), cache: 60 }) },
  {
    method: 'GET',
    pattern: /^\/api\/public\/articles$/,
    handler: async ({ db, req }) => ({
      body: await listArticles(db, {
        category: req.query.category,
        tag: req.query.tag,
        author: req.query.author,
        q: req.query.q,
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 12,
        year: Number(req.query.year) || undefined,
      }),
      cache: 60,
    }),
  },
  {
    method: 'GET',
    pattern: /^\/api\/public\/article\/(.+)$/,
    handler: async ({ db }, params) => {
      const article = await getArticle(db, decodeURIComponent(params[0]));
      if (!article) throw notFound('That article is not published.');
      return { body: article, cache: 120 };
    },
  },
  { method: 'GET', pattern: /^\/api\/public\/authors$/, handler: async ({ db }) => ({ body: await listAuthors(db), cache: 300 }) },
  { method: 'GET', pattern: /^\/api\/public\/books$/, handler: async ({ db }) => ({ body: await listBooks(db), cache: 300 }) },
  { method: 'GET', pattern: /^\/api\/public\/galleries$/, handler: async ({ db }) => ({ body: await listGalleries(db), cache: 300 }) },
  { method: 'GET', pattern: /^\/api\/public\/videos$/, handler: async ({ db }) => ({ body: await listVideos(db), cache: 300 }) },
  { method: 'GET', pattern: /^\/api\/public\/issues$/, handler: async ({ db }) => ({ body: await listIssues(db), cache: 300 }) },
  {
    method: 'GET',
    pattern: /^\/api\/public\/music$/,
    handler: async ({ db, req }) => ({ body: await listMusic(db, Number(req.query.limit) || 100), cache: 120 }),
  },
  { method: 'GET', pattern: /^\/api\/public\/forum$/, handler: async ({ db }) => ({ body: await listForum(db), cache: 30 }) },
  {
    method: 'GET',
    pattern: /^\/api\/public\/topic\/(.+)$/,
    handler: async ({ db }, params) => {
      const topic = await getTopic(db, decodeURIComponent(params[0]));
      if (!topic) throw notFound('That topic is not available.');
      return { body: topic, cache: 30 };
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/public\/comments$/,
    handler: async ({ db, req }) => {
      const blogId = (req.query.blogId || '').trim();
      if (!blogId) throw badRequest('Which article? Pass blogId.');
      return { body: await listComments(db, blogId), cache: 30 };
    },
  },

];

/* A per-instance limiter: it slows a single client down, and is honest about
   being an approximation — the database's own lockout is the real backstop. */
const hits = new Map<string, { count: number; reset: number }>();
function limit(key: string, max: number, windowMs: number): void {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > max) throw tooMany();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}

function cors(env: Env, origin: string | undefined): Record<string, string> {
  const allow = origin && (env.allowedOrigins.includes('*') || env.allowedOrigins.includes(origin)) ? origin : '';
  return allow
    ? {
        'access-control-allow-origin': allow,
        'access-control-allow-headers': 'authorization, content-type, x-dashboard-session',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-max-age': '86400',
        vary: 'origin',
      }
    : {};
}

export async function handle(req: ApiRequest, env: Env = readEnv()): Promise<ApiResponse> {
  const path = req.path.replace(/\/+$/, '') || '/';
  const base: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    ...cors(env, req.headers.origin),
  };

  if (req.method === 'OPTIONS') return { status: 204, body: null, headers: base };

  try {
    limit(`ip:${req.ip || 'unknown'}`, 120, 60_000);
    const route = routes.find((candidate) => candidate.method === req.method && candidate.pattern.test(path));
    if (!route) throw notFound(`No API route for ${req.method} ${path}.`);

    const db = new Db(env);
    const ctx: Ctx = { env, db, req };

    if (route.studioAuth) {
      // The retained dashboard uses the publishable key and an opaque session
      // header. A Bearer JWT is also accepted when the newer auth flow is set up.
      assertConfigured(env, 'data');
      ctx.studio = await requireStudioSession(db, req.headers, env);
      const allowedPermissions = route.permission
        ? [route.permission, ...(route.additionalPermissions ?? [])]
        : [];
      if (allowedPermissions.length && !allowedPermissions.some((permission) => hasDashboardPermission(ctx.studio as StudioSession, permission))) {
        throw forbidden(`This needs the ${allowedPermissions.join(' or ')} permission.`);
      }
    } else if (route.auth) {
      assertConfigured(env, 'both');
      const token = bearerToken(req.headers);
      if (!token) throw unauthorized('Send Authorization: Bearer <token>.');
      ctx.claims = verifyToken(token, env.jwtSecret);
    } else {
      assertConfigured(env, 'data');
    }

    const params = (route.pattern.exec(path) ?? []).slice(1);
    const result = await route.handler(ctx, params);
    const cache = result.cache ?? 0;
    return {
      status: 200,
      body: result.body,
      headers: {
        ...base,
        'cache-control': cache ? `public, max-age=0, s-maxage=${cache}, stale-while-revalidate=600` : 'no-store',
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      const headers: Record<string, string> = { ...base, 'cache-control': 'no-store' };
      if (error.status === 401) headers['www-authenticate'] = 'Bearer';
      if (error.status === 429) headers['retry-after'] = '60';
      return { status: error.status, body: error.toJSON(), headers };
    }
    // Never echo an unknown error: it may carry a connection string or a key.
    return {
      status: 500,
      body: { error: { code: 'internal_error', message: 'The API could not complete that request.' } },
      headers: { ...base, 'cache-control': 'no-store' },
    };
  }
}
