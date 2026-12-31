import type { Db } from './db.js';
import type { Env } from './env.js';
import { badRequest, notFound, unauthorized } from './errors.js';
import { nfc } from './format.js';
import { bearerToken, verifyToken } from './jwt.js';

/** Studio-only article records, including drafts and editorial metadata. */
export interface StudioArticleRecord {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  content: string;
  category: string;
  categorySlug: string;
  author: string;
  authorImage: string;
  tags: string[];
  slug: string;
  path: string;
  publishedDate: string;
  createdAt: string;
  seoDescription: string;
  status: string;
  featured: boolean;
  slider: boolean;
  special: boolean;
  views: number;
  minutes: number;
}

export interface StudioSession {
  /** The opaque database session, never returned to the browser. */
  sid: string;
  user: { id: string; username: string; name: string; role: string };
  permissions: string[];
  roleSlug: string;
  expiresAt: string | null;
}

interface DashboardRole {
  name?: string;
  role_slug?: string;
  permissions?: string[];
}

interface DashboardUser {
  id?: string;
  username?: string;
  display_name?: string;
  name?: string;
  role?: string | DashboardRole;
  role_slug?: string;
  permissions?: string[];
}

interface DashboardSessionPayload {
  ok?: boolean;
  error?: string;
  expires_at?: string;
  user?: DashboardUser;
}

interface StudioBlogRow {
  id: string;
  title: string | null;
  sub_title: string | null;
  image: string | null;
  content?: string | null;
  category_title: string | null;
  category_slug: string | null;
  author_name: string | null;
  author_image: string | null;
  tags: string[] | null;
  slug: string | null;
  is_slider: boolean | null;
  is_feature: boolean | null;
  is_special_article: boolean | null;
  views_count: number | null;
  reading_time_minutes: number | null;
  published_date: string | null;
  created_at: string | null;
  seo_description: string | null;
  status: string | null;
}

const STUDIO_LIST_COLUMNS =
  'id,title,sub_title,image,category_title,category_slug,author_name,author_image,tags,slug,is_slider,is_feature,is_special_article,views_count,reading_time_minutes,published_date,created_at,seo_description,status';
const STUDIO_DETAIL_COLUMNS = `${STUDIO_LIST_COLUMNS},content`;

/**
 * Validate either the retained opaque dashboard session or the short-lived JWT
 * used by the server auth API. The database remains the final authority on
 * session revocation; a JWT alone is never enough for a studio request.
 */
export async function requireDashboardSession(db: Db, token: string): Promise<StudioSession> {
  const cleanToken = token.trim();
  if (!cleanToken || cleanToken.length > 4096) {
    throw unauthorized('Sign in to the studio to continue.');
  }
  const response = await db.rpc<DashboardSessionPayload | DashboardSessionPayload[]>(
    'dashboard_session',
    {},
    cleanToken,
  );
  const payload = Array.isArray(response) ? response[0] : response;
  if (!payload?.ok || !payload.user) {
    throw unauthorized(payload?.error || 'Your studio session has expired. Sign in again.');
  }

  const expiresAt = payload.expires_at || null;
  if (expiresAt) {
    const expiry = Date.parse(expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      throw unauthorized('Your studio session has expired. Sign in again.');
    }
  }

  const user = payload.user;
  const roleObject = typeof user.role === 'object' && user.role !== null ? user.role : null;
  const role = typeof user.role === 'string' ? user.role : roleObject?.name || '';
  const roleSlug = String(user.role_slug || roleObject?.role_slug || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  const rawPermissions = Array.isArray(user.permissions)
    ? user.permissions
    : Array.isArray(roleObject?.permissions)
      ? roleObject.permissions
      : [];
  const permissions = [...new Set(rawPermissions.map((permission) => String(permission)))];

  return {
    sid: cleanToken,
    user: {
      id: String(user.id || ''),
      username: String(user.username || ''),
      name: String(user.display_name || user.name || user.username || 'Studio user'),
      role,
    },
    permissions,
    roleSlug,
    expiresAt,
  };
}

/** Read the credential from the retained session header or a Bearer JWT. */
export async function requireStudioSession(
  db: Db,
  headers: Record<string, string | undefined>,
  env: Env,
): Promise<StudioSession> {
  const retained = headers['x-dashboard-session'] || headers['X-Dashboard-Session'];
  if (retained) return requireDashboardSession(db, retained);

  const token = bearerToken(headers);
  if (!token) throw unauthorized('Sign in to the studio to continue.');
  const claims = verifyToken(token, env.jwtSecret);
  return requireDashboardSession(db, claims.sid);
}

/** The old dashboard called this permission `blogs`; accept Studio aliases too. */
export function hasDashboardPermission(session: StudioSession, permission = 'blogs'): boolean {
  const role = session.user.role.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (
    session.roleSlug === 'super-admin'
    || session.roleSlug === 'superadmin'
    || role === 'super-admin'
    || role === 'superadmin'
  ) return true;
  if (session.permissions.includes('*')) return true;
  const aliases = permission === 'blogs'
    ? ['blogs', 'blog', 'articles', 'article']
    : [permission];
  return aliases.some((alias) => session.permissions.includes(alias));
}

function articleId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('Article not found.'); }
  // Keep the value out of PostgREST filter grammar while allowing UUIDs and
  // the simple identifiers used by local fixtures.
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('Article not found.');
  return id;
}

function toStudioArticle(row: StudioBlogRow): StudioArticleRecord {
  const createdAt = row.created_at || '';
  const publishedDate = (row.published_date || '').slice(0, 10);
  // Public article URLs have always used created_at as a fallback when a
  // published row has no explicit date. Keep that fallback for the URL only;
  // publishedDate must remain empty so an editor cannot accidentally save it.
  const pathDate = publishedDate || createdAt.slice(0, 10);
  const slug = nfc(row.slug);
  const path = slug && pathDate.length >= 7
    ? `/${pathDate.slice(0, 4)}/${pathDate.slice(5, 7)}/${slug}.kehem`
    : '';
  return {
    id: row.id,
    title: nfc(row.title) || 'Untitled article',
    subtitle: nfc(row.sub_title),
    image: row.image || '',
    content: row.content || '',
    category: nfc(row.category_title),
    categorySlug: nfc(row.category_slug),
    author: nfc(row.author_name),
    authorImage: row.author_image || '',
    tags: Array.isArray(row.tags) ? row.tags.map(nfc).filter(Boolean) : [],
    slug,
    path,
    publishedDate,
    createdAt,
    seoDescription: nfc(row.seo_description),
    status: nfc(row.status) || 'Draft',
    featured: Boolean(row.is_feature),
    slider: Boolean(row.is_slider),
    special: Boolean(row.is_special_article),
    views: Number(row.views_count) || 0,
    minutes: Number(row.reading_time_minutes) || 0,
  };
}

/** Read every page so the studio table is not silently limited to 50 rows. */
export async function listStudioArticles(db: Db, session: StudioSession): Promise<StudioArticleRecord[]> {
  const rows: StudioBlogRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<StudioBlogRow>('blogs', {
      select: STUDIO_LIST_COLUMNS,
      order: 'published_date.desc.nullslast,id.asc',
      limit: pageSize,
      offset,
      count: true,
      session: session.sid,
    });
    if (!result.rows.length) break;
    rows.push(...result.rows);
    // Advance by what came back, not by the requested limit. A PostgREST
    // max-rows setting can be smaller than pageSize; offsetting by pageSize
    // would skip rows in that case.
    offset += result.rows.length;
    if (result.total !== null && rows.length >= result.total) break;
    // A missing content-range total does not prove that a short page is the
    // end: the server may have capped it. Ask for the next page instead.
  }
  return rows.map(toStudioArticle);
}

export async function getStudioArticle(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<StudioArticleRecord> {
  const id = articleId(value);
  const { rows } = await db.select<StudioBlogRow>('blogs', {
    select: STUDIO_DETAIL_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  const row = rows[0];
  if (!row) throw notFound('Article not found.');
  return toStudioArticle(row);
}

const STRING_FIELDS = [
  'title', 'sub_title', 'image', 'content', 'category_title', 'category_slug',
  'author_name', 'author_image', 'slug', 'seo_description', 'status',
] as const;

/** Only explicitly editable columns cross the API boundary. */
function editableValues(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the article changes as an object.');
  }
  const input = body as Record<string, unknown>;
  const values: Record<string, unknown> = {};

  for (const field of STRING_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    const value = input[field];
    if (value === null) {
      if (field === 'title' || field === 'status') throw badRequest(`${field} cannot be empty.`);
      values[field] = null;
      continue;
    }
    if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
    if (field === 'title' && !value.trim()) throw badRequest('The article title cannot be empty.');
    if (field === 'status' && !value.trim()) throw badRequest('The article status cannot be empty.');
    values[field] = value;
  }

  if (Object.prototype.hasOwnProperty.call(input, 'published_date')) {
    const value = input.published_date;
    if (value === null || value === '') values.published_date = null;
    else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const parsed = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        throw badRequest('published_date must be a real calendar date.');
      }
      values.published_date = value;
    } else throw badRequest('published_date must use YYYY-MM-DD.');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'tags')) {
    const value = input.tags;
    if (value === null) values.tags = [];
    else if (Array.isArray(value) && value.every((tag) => typeof tag === 'string')) {
      values.tags = value.map((tag) => tag.trim()).filter(Boolean);
    } else throw badRequest('tags must be an array of text.');
  }

  for (const field of ['is_slider', 'is_feature', 'is_special_article']) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    if (typeof input[field] !== 'boolean') throw badRequest(`${field} must be true or false.`);
    values[field] = input[field];
  }

  if (!Object.keys(values).length) throw badRequest('No article changes were supplied.');
  return values;
}

export async function updateStudioArticle(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioArticleRecord> {
  const id = articleId(value);
  const values = editableValues(body);
  const updated = await db.patch('blogs', { id: `eq.${id}` }, values, session.sid, true);
  if (!updated.length) throw notFound('Article not found or could not be updated.');
  return getStudioArticle(db, id, session);
}

export async function deleteStudioArticle(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string }> {
  const id = articleId(value);
  const removed = await db.remove('blogs', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Article not found or could not be deleted.');
  return { ok: true, id };
}
