import type { Db } from './db.js';
import type { Env } from './env.js';
import { ApiError, badRequest, notFound, unauthorized } from './errors.js';
import { nfc } from './format.js';
import { bearerToken, verifyToken } from './jwt.js';

/** Studio-only article records, including drafts and editorial metadata. */
export interface StudioArticleRecord {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  imgbbDeleteUrl: string;
  imageMeta: Record<string, unknown>;
  inlineMedia: Record<string, unknown>[];
  content: string;
  category: string;
  categorySlug: string;
  categoryId: string;
  author: string;
  authorImage: string;
  authorId: string;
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
  imgbb_delete_url?: string | null;
  image_meta?: Record<string, unknown> | null;
  inline_media?: Record<string, unknown>[] | null;
  content?: string | null;
  category_id?: string | null;
  category_title: string | null;
  category_slug: string | null;
  author_id?: string | null;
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
  'id,title,sub_title,image,category_id,category_title,category_slug,author_id,author_name,author_image,tags,slug,is_slider,is_feature,is_special_article,views_count,reading_time_minutes,published_date,created_at,seo_description,status';
const STUDIO_DETAIL_COLUMNS = `${STUDIO_LIST_COLUMNS},content,imgbb_delete_url,image_meta,inline_media`;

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
    imgbbDeleteUrl: row.imgbb_delete_url || '',
    imageMeta: row.image_meta && typeof row.image_meta === 'object' && !Array.isArray(row.image_meta)
      ? row.image_meta
      : {},
    inlineMedia: Array.isArray(row.inline_media)
      ? row.inline_media.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
      : [],
    content: row.content || '',
    category: nfc(row.category_title),
    categorySlug: nfc(row.category_slug),
    categoryId: row.category_id || '',
    author: nfc(row.author_name),
    authorImage: row.author_image || '',
    authorId: row.author_id || '',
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

export interface StudioTagSuggestion {
  tag: string;
  count: number;
}

export interface StudioCategory {
  id: string;
  title: string;
  slug: string;
  subTitle: string;
  iconName: string;
  thumbnail: string;
}

interface StudioCategoryRow {
  id: string;
  title: string | null;
  slug: string | null;
  sub_title?: string | null;
  icon_name?: string | null;
  thumbnail?: string | null;
}

const STUDIO_CATEGORY_COLUMNS = 'id,title,slug,sub_title,icon_name,thumbnail';

function toStudioCategory(row: StudioCategoryRow): StudioCategory {
  return {
    id: row.id,
    title: nfc(row.title),
    slug: nfc(row.slug),
    subTitle: nfc(row.sub_title),
    iconName: nfc(row.icon_name) || 'layer-group',
    thumbnail: row.thumbnail || '',
  };
}

/** Read every category page; the management table must not be capped at 50 rows. */
export async function listStudioCategories(db: Db, session: StudioSession): Promise<StudioCategory[]> {
  const rows: StudioCategoryRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<StudioCategoryRow>('categories', {
      select: STUDIO_CATEGORY_COLUMNS,
      order: 'title.asc,id.asc',
      limit: pageSize,
      offset,
      count: true,
      session: session.sid,
    });
    if (!result.rows.length) break;
    rows.push(...result.rows);
    offset += result.rows.length;
    if (result.total !== null && rows.length >= result.total) break;
  }
  return rows.map(toStudioCategory);
}

export interface StudioArticleOptions {
  categories: { id: string; title: string; slug: string; thumbnail: string }[];
  authors: { id: string; title: string; image: string }[];
  canManageCategories: boolean;
}

/** Tags are suggested only from published articles, never from drafts. */
export async function listStudioTags(db: Db, session: StudioSession): Promise<StudioTagSuggestion[]> {
  const counts = new Map<string, { tag: string; count: number }>();
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<{ tags: string[] | null }>('blogs', {
      select: 'tags',
      filters: { status: 'eq.Publish' },
      limit: pageSize,
      offset,
      count: true,
      session: session.sid,
    });
    if (!result.rows.length) break;
    for (const row of result.rows) {
      const seen = new Set<string>();
      for (const raw of row.tags ?? []) {
        const tag = nfc(raw).replace(/^#+/, '').replace(/\s+/g, ' ');
        if (!tag) continue;
        const key = tag.toLocaleLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const current = counts.get(key);
        if (current) current.count += 1;
        else counts.set(key, { tag, count: 1 });
      }
    }
    offset += result.rows.length;
    if (result.total !== null && offset >= result.total) break;
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'bn'));
}

/** Relationship choices are editorial reference data, not submission profiles. */
export async function listStudioArticleOptions(db: Db, session: StudioSession): Promise<StudioArticleOptions> {
  const [categories, authors] = await Promise.all([
    db.select<{ id: string; title: string | null; slug: string | null; thumbnail: string | null }>('categories', {
      select: 'id,title,slug,thumbnail', order: 'title.asc', limit: 200, session: session.sid,
    }),
    db.select<{ id: string; title: string | null; image: string | null }>('authors', {
      select: 'id,title,image', order: 'title.asc', limit: 500, session: session.sid,
    }),
  ]);
  return {
    categories: categories.rows.map((row) => ({
      id: row.id, title: nfc(row.title), slug: nfc(row.slug), thumbnail: row.thumbnail || '',
    })),
    authors: authors.rows.map((row) => ({ id: row.id, title: nfc(row.title), image: row.image || '' })),
    canManageCategories: hasDashboardPermission(session, 'categories'),
  };
}

function categoryText(value: unknown, field: string, maxLength: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
  const clean = nfc(value).replace(/\s+/g, ' ');
  if (clean.length > maxLength) throw badRequest(`${field} is too long.`);
  return clean;
}

function categoryThumbnail(value: unknown): string {
  const thumbnail = categoryText(value, 'thumbnail', 2048);
  if (!thumbnail) return '';
  try {
    const url = new URL(thumbnail);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Unsupported protocol');
  } catch {
    throw badRequest('thumbnail must be an HTTP(S) image URL.');
  }
  return thumbnail;
}

function categoryId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('Category not found.'); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('Category not found.');
  return id;
}

/** Unicode-aware category slugs, matching the old dashboard's slug rules. */
function slugifyCategory(value: string): string {
  const clean = value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '');
}

/** Create a real category using the same allow-listed fields as the old dashboard. */
export async function createStudioCategory(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioCategory> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the category changes as an object.');
  }
  const input = body as Record<string, unknown>;
  const title = categoryText(input.title, 'title', 120);
  if (!title) throw badRequest('Category title cannot be empty.');
  const suppliedSlug = categoryText(input.slug, 'slug', 180);
  const slug = slugifyCategory(suppliedSlug || title);
  if (!slug) throw badRequest('Category title must contain a letter or number.');
  const subTitle = categoryText(input.sub_title, 'sub_title', 500);
  const iconName = categoryText(input.icon_name, 'icon_name', 80) || 'layer-group';
  if (!/^[a-z0-9-]+$/i.test(iconName)) throw badRequest('icon_name must be a Font Awesome icon name.');
  const thumbnail = categoryThumbnail(input.thumbnail);

  const existing = await db.select<{ id: string }>('categories', {
    select: 'id', filters: { slug: `eq.${slug}` }, limit: 1, session: session.sid,
  });
  if (existing.rows.length) throw new ApiError(409, 'category_exists', 'That category slug is already in use.');

  const values: Record<string, unknown> = { title, sub_title: subTitle, slug, icon_name: iconName };
  // Keep the original create payload when no thumbnail is supplied. The
  // database default is an empty thumbnail; callers may provide one explicitly.
  if (Object.prototype.hasOwnProperty.call(input, 'thumbnail')) values.thumbnail = thumbnail;
  let inserted: Record<string, unknown>[];
  try {
    inserted = await db.insert('categories', values, session.sid, true);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409 && cause.code === '23505') {
      throw new ApiError(409, 'category_exists', 'That category slug is already in use.');
    }
    throw cause;
  }
  const row = inserted[0];
  if (!row || typeof row.id !== 'string') throw notFound('The new category could not be loaded after creation.');
  return {
    id: row.id,
    title: typeof row.title === 'string' ? nfc(row.title) || title : title,
    slug: typeof row.slug === 'string' ? nfc(row.slug) || slug : slug,
    subTitle: typeof row.sub_title === 'string' ? nfc(row.sub_title) : '',
    iconName: typeof row.icon_name === 'string' ? nfc(row.icon_name) || iconName : iconName,
    thumbnail: typeof row.thumbnail === 'string' ? row.thumbnail : thumbnail,
  };
}

/**
 * Update only the allow-listed category fields. The database trigger keeps
 * linked article category snapshots in sync when title or slug changes; this
 * endpoint deliberately has no delete operation or article-delete handling.
 */
export async function updateStudioCategory(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioCategory> {
  const id = categoryId(value);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the category changes as an object.');
  }
  const input = body as Record<string, unknown>;
  const has = (field: string): boolean => Object.prototype.hasOwnProperty.call(input, field);
  const values: Record<string, unknown> = {};

  if (has('title')) {
    const title = categoryText(input.title, 'title', 120);
    if (!title) throw badRequest('Category title cannot be empty.');
    values.title = title;
  }
  if (has('slug')) {
    const suppliedSlug = categoryText(input.slug, 'slug', 180);
    const slug = slugifyCategory(suppliedSlug);
    if (!slug) throw badRequest('Category slug cannot be empty.');
    values.slug = slug;
  }
  if (has('sub_title')) values.sub_title = categoryText(input.sub_title, 'sub_title', 500);
  if (has('icon_name')) {
    const iconName = categoryText(input.icon_name, 'icon_name', 80) || 'layer-group';
    if (!/^[a-z0-9-]+$/i.test(iconName)) throw badRequest('icon_name must be a Font Awesome icon name.');
    values.icon_name = iconName;
  }
  if (has('thumbnail')) values.thumbnail = categoryThumbnail(input.thumbnail);
  if (!Object.keys(values).length) throw badRequest('No category changes were supplied.');

  if (typeof values.slug === 'string') {
    const existing = await db.select<{ id: string }>('categories', {
      select: 'id',
      filters: { slug: `eq.${values.slug}`, id: `neq.${id}` },
      limit: 1,
      session: session.sid,
    });
    if (existing.rows.length) {
      throw new ApiError(409, 'category_exists', 'That category slug is already in use.');
    }
  }

  let updated: Record<string, unknown>[];
  try {
    updated = await db.patch('categories', { id: `eq.${id}` }, values, session.sid, true);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409 && cause.code === '23505') {
      throw new ApiError(409, 'category_exists', 'That category slug is already in use.');
    }
    throw cause;
  }
  const row = updated[0];
  if (!row || typeof row.id !== 'string') throw notFound('Category not found.');
  return {
    id: row.id,
    title: typeof row.title === 'string' ? nfc(row.title) : typeof values.title === 'string' ? values.title : '',
    slug: typeof row.slug === 'string' ? nfc(row.slug) : typeof values.slug === 'string' ? values.slug : '',
    subTitle: typeof row.sub_title === 'string' ? nfc(row.sub_title) : typeof values.sub_title === 'string' ? values.sub_title : '',
    iconName: typeof row.icon_name === 'string'
      ? nfc(row.icon_name) || 'layer-group'
      : typeof values.icon_name === 'string' ? values.icon_name : 'layer-group',
    thumbnail: typeof row.thumbnail === 'string'
      ? row.thumbnail
      : typeof values.thumbnail === 'string' ? values.thumbnail : '',
  };
}

const STRING_FIELDS = [
  'title', 'sub_title', 'image', 'content', 'category_title', 'category_slug',
  'author_name', 'author_image', 'slug', 'seo_description', 'status', 'imgbb_delete_url',
] as const;

export function jsonObject(value: unknown, field: string): Record<string, unknown> {
  if (value === null) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest(`${field} must be an object.`);
  }
  const record = value as Record<string, unknown>;
  const serialized = JSON.stringify(record);
  if (!serialized || serialized.length > 32_768) throw badRequest(`${field} is too large.`);
  return record;
}

export function inlineMedia(value: unknown): Record<string, unknown>[] {
  if (value === null) return [];
  if (!Array.isArray(value) || value.length > 100) throw badRequest('inline_media must be an array of at most 100 images.');
  const fields = ['url', 'display_url', 'delete_url', 'filename', 'mime', 'provider', 'uploaded_at'] as const;
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw badRequest('Each inline image must be an object.');
    const source = item as Record<string, unknown>;
    if (typeof source.url !== 'string' || !source.url.trim()) throw badRequest('Each inline image needs a URL.');
    const result: Record<string, unknown> = { url: source.url };
    for (const field of fields.slice(1)) {
      if (source[field] === undefined) continue;
      if (source[field] === null && field === 'uploaded_at') {
        result[field] = null;
        continue;
      }
      if (typeof source[field] !== 'string') throw badRequest(`inline_media.${field} must be text.`);
      result[field] = source[field];
    }
    if (source.size !== undefined) {
      const size = Number(source.size);
      if (!Number.isFinite(size) || size < 0) throw badRequest('inline_media.size must be a positive number.');
      result.size = size;
    }
    const serialized = JSON.stringify(result);
    if (serialized.length > 4096) throw badRequest('An inline image metadata record is too large.');
    return result;
  });
}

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
      // These blogs columns are NOT NULL. Empty text is safer than sending a
      // null from an older editor when a thumbnail or description is cleared.
      values[field] = '';
      continue;
    }
    if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
    if (field === 'title' && !value.trim()) throw badRequest('The article title cannot be empty.');
    if (field === 'status' && !['Draft', 'Publish'].includes(value)) {
      throw badRequest('status must be Draft or Publish.');
    }
    if (field === 'imgbb_delete_url' && value.length > 2048) throw badRequest('imgbb_delete_url is too long.');
    values[field] = value;
  }

  for (const field of ['category_id', 'author_id']) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    const value = input[field];
    if (value === null || value === '') values[field] = null;
    else if (typeof value === 'string' && value.trim().length <= 100) values[field] = value.trim();
    else throw badRequest(`${field} must be a database identifier or null.`);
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
      const tags: string[] = [];
      const seen = new Set<string>();
      for (const raw of value) {
        const tag = nfc(raw).replace(/^#+/, '').replace(/\s+/g, ' ');
        if (!tag || tag.length > 120) continue;
        const key = tag.toLocaleLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        tags.push(tag);
        if (tags.length >= 30) break;
      }
      values.tags = tags;
    } else throw badRequest('tags must be an array of text.');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'image_meta')) values.image_meta = jsonObject(input.image_meta, 'image_meta');
  if (Object.prototype.hasOwnProperty.call(input, 'inline_media')) values.inline_media = inlineMedia(input.inline_media);

  for (const field of ['is_slider', 'is_feature', 'is_special_article']) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    if (typeof input[field] !== 'boolean') throw badRequest(`${field} must be true or false.`);
    values[field] = input[field];
  }

  if (!Object.keys(values).length) throw badRequest('No article changes were supplied.');
  return values;
}

/** Unicode-aware slugs retain Bengali letters and combining vowel marks. */
export function slugifyArticle(value: string): string {
  const clean = value
    .normalize('NFC')
    .replace(/\.kehem$/i, '')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\p{L}\p{N}\p{M}-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const shortened = Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '');
  return shortened || `article-${Date.now().toString(36)}`;
}

const textValue = (values: Record<string, unknown>, field: string): string =>
  typeof values[field] === 'string' ? values[field] as string : '';

/** Create a publishable blogs row; never copy submitted_blogs-only fields. */
export async function createStudioArticle(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioArticleRecord> {
  const values = editableValues(body);
  const title = textValue(values, 'title').trim();
  if (!title) throw badRequest('The article title cannot be empty.');
  const suppliedSlug = textValue(values, 'slug').trim();
  const status = values.status === undefined ? 'Draft' : textValue(values, 'status');
  const record: Record<string, unknown> = {
    title,
    sub_title: textValue(values, 'sub_title'),
    image: textValue(values, 'image'),
    imgbb_delete_url: textValue(values, 'imgbb_delete_url'),
    image_meta: values.image_meta ?? {},
    inline_media: values.inline_media ?? [],
    content: textValue(values, 'content'),
    category_id: values.category_id ?? null,
    category_title: textValue(values, 'category_title'),
    category_slug: textValue(values, 'category_slug'),
    author_id: values.author_id ?? null,
    author_name: textValue(values, 'author_name'),
    author_image: textValue(values, 'author_image'),
    status,
    tags: values.tags ?? [],
    seo_description: textValue(values, 'seo_description'),
    slug: suppliedSlug ? slugifyArticle(suppliedSlug) : slugifyArticle(title),
    is_slider: values.is_slider ?? false,
    is_feature: values.is_feature ?? false,
    is_special_article: values.is_special_article ?? false,
    published_date: values.published_date ?? null,
  };
  const automaticSlug = !suppliedSlug;
  const baseSlug = String(record.slug);
  let inserted: Record<string, unknown>[] = [];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      inserted = await db.insert('blogs', record, session.sid, true);
      break;
    } catch (cause) {
      const duplicate = cause instanceof ApiError && cause.status === 409 && cause.code === '23505';
      if (!duplicate) throw cause;
      if (!automaticSlug) throw new ApiError(409, 'slug_taken', 'That URL slug is already in use.');
      if (attempt === 5) throw new ApiError(409, 'slug_taken', 'The article slug could not be made unique.');
      record.slug = `${baseSlug}-${attempt + 2}`;
    }
  }
  const id = typeof inserted[0]?.id === 'string' ? inserted[0].id : '';
  if (!id) throw notFound('The new article could not be loaded after creation.');
  return getStudioArticle(db, id, session);
}

export async function updateStudioArticle(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioArticleRecord> {
  const id = articleId(value);
  const values = editableValues(body);
  if (values.slug === '') throw badRequest('The article slug cannot be empty.');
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
