import type { Db } from './db.js';
import { badRequest, notFound } from './errors.js';
import { nfc } from './format.js';
import { inlineMedia, jsonObject, slugifyArticle } from './studio.js';
import type { StudioArticleRecord, StudioSession } from './studio.js';

/** A reader contribution, represented with the same editorial shape as a blog. */
export interface StudioUserArticleRecord extends StudioArticleRecord {
  contentTitle: string;
  writerName: string;
  writerDesignation: string;
  writerEmail: string;
  writerFacebook: string;
  designation: string;
  address: string;
  phone: string;
  writerProfileImage: string;
  writerProfileDeleteUrl: string;
  writerProfileMeta: Record<string, unknown>;
  reviewedAt: string;
  convertedBlogId: string;
  userId: string;
  updatedAt: string;
  seoTitle: string;
}

interface UserArticleRow {
  id: string;
  title: string | null;
  content_title: string | null;
  thumbnail: string | null;
  imgbb_delete_url?: string | null;
  thumbnail_meta?: Record<string, unknown> | null;
  inline_media?: Record<string, unknown>[] | null;
  content?: string | null;
  category_id?: string | null;
  writer_name: string | null;
  writer_designation?: string | null;
  writer_profile_image?: string | null;
  writer_profile_delete_url?: string | null;
  writer_profile_meta?: Record<string, unknown> | null;
  writer_email?: string | null;
  writer_facebook?: string | null;
  designation?: string | null;
  address?: string | null;
  phone?: string | null;
  tags?: string[] | null;
  slug?: string | null;
  is_slider?: boolean | null;
  is_feature?: boolean | null;
  is_special_article?: boolean | null;
  created_at: string | null;
  updated_at?: string | null;
  reviewed_at?: string | null;
  converted_blog_id?: string | null;
  user_id?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  status: string | null;
}

// Keep list responses light. The editor requests the detail columns separately.
const USER_LIST_COLUMNS = 'id,title,content_title,thumbnail,category_id,writer_name,writer_profile_image,tags,slug,is_slider,is_feature,is_special_article,created_at,updated_at,reviewed_at,converted_blog_id,user_id,seo_description,status';
const USER_DETAIL_COLUMNS = `${USER_LIST_COLUMNS},content,imgbb_delete_url,thumbnail_meta,inline_media,writer_designation,writer_profile_delete_url,writer_profile_meta,writer_email,writer_facebook,designation,address,phone,seo_title`;

const USER_STATUSES = ['Pending', 'Reviewed', 'Approved', 'Rejected', 'Published'] as const;
const USER_TEXT_FIELDS = [
  'title', 'content_title', 'content', 'thumbnail', 'imgbb_delete_url',
  'writer_name', 'writer_designation', 'writer_profile_image',
  'writer_profile_delete_url', 'writer_email', 'writer_facebook', 'designation',
  'address', 'phone', 'slug', 'seo_title', 'seo_description', 'status',
] as const;
const REQUIRED_USER_TEXT_FIELDS = new Set(['title', 'content', 'writer_name', 'status']);
const USER_TEXT_LIMITS: Partial<Record<(typeof USER_TEXT_FIELDS)[number], number>> = {
  title: 300,
  content_title: 500,
  writer_name: 200,
  writer_designation: 200,
  writer_email: 320,
  writer_facebook: 2048,
  designation: 200,
  address: 500,
  phone: 100,
  slug: 180,
  seo_title: 300,
  seo_description: 500,
  imgbb_delete_url: 2048,
  writer_profile_delete_url: 2048,
};

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function mediaValue(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item) => item && typeof item === 'object' && !Array.isArray(item)) as Record<string, unknown>[]
    : [];
}

function toUserArticle(row: UserArticleRow): StudioUserArticleRecord {
  const createdAt = row.created_at || '';
  return {
    id: row.id,
    title: nfc(row.title) || 'Untitled article',
    subtitle: nfc(row.content_title),
    image: row.thumbnail || '',
    imgbbDeleteUrl: row.imgbb_delete_url || '',
    imageMeta: objectValue(row.thumbnail_meta),
    inlineMedia: mediaValue(row.inline_media),
    content: row.content || '',
    // submitted_blogs stores category_id, not the denormalized blog labels.
    category: '',
    categorySlug: '',
    categoryId: row.category_id || '',
    author: nfc(row.writer_name),
    authorImage: row.writer_profile_image || '',
    authorId: '',
    tags: Array.isArray(row.tags) ? row.tags.map(nfc).filter(Boolean) : [],
    slug: nfc(row.slug),
    // A submission is not a blogs row and must not link to a blog URL.
    path: '',
    publishedDate: '',
    createdAt,
    seoDescription: nfc(row.seo_description),
    status: nfc(row.status) || 'Pending',
    featured: Boolean(row.is_feature),
    slider: Boolean(row.is_slider),
    special: Boolean(row.is_special_article),
    views: 0,
    minutes: 0,
    contentTitle: nfc(row.content_title),
    writerName: nfc(row.writer_name),
    writerDesignation: nfc(row.writer_designation),
    writerEmail: nfc(row.writer_email),
    writerFacebook: nfc(row.writer_facebook),
    designation: nfc(row.designation),
    address: nfc(row.address),
    phone: nfc(row.phone),
    writerProfileImage: row.writer_profile_image || '',
    writerProfileDeleteUrl: row.writer_profile_delete_url || '',
    writerProfileMeta: objectValue(row.writer_profile_meta),
    reviewedAt: row.reviewed_at || '',
    convertedBlogId: row.converted_blog_id || '',
    userId: row.user_id || '',
    updatedAt: row.updated_at || '',
    seoTitle: nfc(row.seo_title),
  };
}

function userArticleId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('User article not found.'); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('User article not found.');
  return id;
}

/** Read every page; neither the signed-in user nor a 30-row reader cap applies. */
export async function listStudioUserArticles(db: Db, session: StudioSession): Promise<StudioUserArticleRecord[]> {
  const rows: UserArticleRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<UserArticleRow>('submitted_blogs', {
      select: USER_LIST_COLUMNS,
      order: 'created_at.desc.nullslast,id.asc',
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
  return rows.map(toUserArticle);
}

export async function getStudioUserArticle(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<StudioUserArticleRecord> {
  const id = userArticleId(value);
  const { rows } = await db.select<UserArticleRow>('submitted_blogs', {
    select: USER_DETAIL_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  const row = rows[0];
  if (!row) throw notFound('User article not found.');
  return toUserArticle(row);
}

/** Only submission-owned editorial fields cross the API boundary. */
function editableUserValues(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the user article changes as an object.');
  }
  const input = body as Record<string, unknown>;
  const values: Record<string, unknown> = {};

  for (const field of USER_TEXT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    const value = input[field];
    if (value === null) {
      if (REQUIRED_USER_TEXT_FIELDS.has(field)) throw badRequest(`${field} cannot be empty.`);
      values[field] = '';
      continue;
    }
    if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
    const clean = field === 'title' || field === 'writer_name' || field === 'status' ? value.trim() : value;
    if (REQUIRED_USER_TEXT_FIELDS.has(field) && !clean.trim()) throw badRequest(`${field} cannot be empty.`);
    if (field === 'status' && !USER_STATUSES.includes(clean as (typeof USER_STATUSES)[number])) {
      throw badRequest(`status must be ${USER_STATUSES.join(', ')}.`);
    }
    const limit = USER_TEXT_LIMITS[field];
    if (limit && clean.length > limit) throw badRequest(`${field} is too long.`);
    values[field] = clean;
  }

  if (Object.prototype.hasOwnProperty.call(input, 'category_id')) {
    const value = input.category_id;
    if (value === null || value === '') values.category_id = null;
    else if (typeof value === 'string' && value.trim().length <= 100) values.category_id = value.trim();
    else throw badRequest('category_id must be a database identifier or null.');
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

  if (Object.prototype.hasOwnProperty.call(input, 'thumbnail_meta')) {
    values.thumbnail_meta = jsonObject(input.thumbnail_meta, 'thumbnail_meta');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'writer_profile_meta')) {
    values.writer_profile_meta = jsonObject(input.writer_profile_meta, 'writer_profile_meta');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'inline_media')) {
    values.inline_media = inlineMedia(input.inline_media);
  }

  for (const field of ['is_slider', 'is_feature', 'is_special_article']) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    if (typeof input[field] !== 'boolean') throw badRequest(`${field} must be true or false.`);
    values[field] = input[field];
  }

  if (!Object.keys(values).length) throw badRequest('No user article changes were supplied.');
  if (typeof values.slug === 'string' && values.slug.trim()) values.slug = slugifyArticle(values.slug);
  return values;
}

export async function updateStudioUserArticle(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioUserArticleRecord> {
  const id = userArticleId(value);
  const values = editableUserValues(body);
  const updated = await db.patch('submitted_blogs', { id: `eq.${id}` }, values, session.sid, true);
  if (!updated.length) throw notFound('User article not found or could not be updated.');
  return getStudioUserArticle(db, id, session);
}

export async function deleteStudioUserArticle(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string }> {
  const id = userArticleId(value);
  const removed = await db.remove('submitted_blogs', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('User article not found or could not be deleted.');
  return { ok: true, id };
}
