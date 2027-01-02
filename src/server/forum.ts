import type { Db } from './db.js';
import { ApiError, badRequest, forbidden, notFound } from './errors.js';
import { nfc, plainText } from './format.js';
import { hasDashboardPermission, type StudioSession } from './studio.js';

export type StudioForumDiscussionStatus = 'Draft' | 'Publish' | 'Unpublish';
export type StudioForumReplyStatus = 'Publish' | 'Unpublish' | 'Removed';

export interface StudioForumCategory {
  id: string;
  slug: string;
  title: string;
  description: string;
  position: number;
  locked: boolean;
  createdAt: string;
}

export interface StudioForumCategorySummary extends StudioForumCategory {
  discussionCount: number;
}

export interface StudioForumDiscussionSummary {
  id: string;
  categoryId: string;
  categoryTitle: string;
  title: string;
  excerpt: string;
  authorName: string;
  status: StudioForumDiscussionStatus;
  official: boolean;
  coverImageUrl: string;
  viewsCount: number;
  repliesCount: number;
  createdAt: string;
  updatedAt: string;
  lastReplyAt: string;
}

export interface StudioForumDiscussion extends StudioForumDiscussionSummary {
  body: string;
  coverDeleteUrl: string;
}

export interface StudioForumReactionCounts {
  likeCount: number;
  dislikeCount: number;
  agreeCount: number;
}

export interface StudioForumReplySummary extends StudioForumReactionCounts {
  id: string;
  discussionId: string;
  discussionTitle: string;
  parentId: string;
  authorName: string;
  status: StudioForumReplyStatus;
  official: boolean;
  excerpt: string;
  createdAt: string;
  editedAt: string;
}

export interface StudioForumReply extends StudioForumReplySummary {
  body: string;
}

export interface StudioForumPayload {
  categories: StudioForumCategorySummary[];
  discussions: StudioForumDiscussionSummary[];
  replies: StudioForumReplySummary[];
  totals: {
    categories: number;
    discussions: number;
    publishedDiscussions: number;
    pendingDiscussions: number;
    hiddenDiscussions: number;
    replies: number;
    visibleReplies: number;
    reactions: number;
  };
}

interface ForumCategoryRow {
  id: string;
  slug?: string | null;
  title?: string | null;
  description?: string | null;
  position?: number | string | null;
  is_locked?: boolean | null;
  created_at?: string | null;
}

interface ForumDiscussionRow {
  id: string;
  category_id?: string | null;
  title?: string | null;
  body?: string | null;
  status?: string | null;
  views_count?: number | string | null;
  replies_count?: number | string | null;
  last_reply_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  cover_image_url?: string | null;
  cover_delete_url?: string | null;
  is_official?: boolean | null;
  author_name?: string | null;
}

interface ForumReplyRow {
  id: string;
  discussion_id?: string | null;
  parent_id?: string | null;
  author_name?: string | null;
  body?: string | null;
  status?: string | null;
  is_official?: boolean | null;
  created_at?: string | null;
  edited_at?: string | null;
}

interface ForumReactionRow {
  reply_id: string;
  kind?: string | null;
}

const DISCUSSION_STATUSES: StudioForumDiscussionStatus[] = ['Draft', 'Publish', 'Unpublish'];
const REPLY_STATUSES: StudioForumReplyStatus[] = ['Publish', 'Unpublish', 'Removed'];
const EMPTY_REACTIONS: StudioForumReactionCounts = { likeCount: 0, dislikeCount: 0, agreeCount: 0 };
const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

const CATEGORY_COLUMNS = 'id,slug,title,description,position,is_locked,created_at';
const DISCUSSION_COLUMNS = 'id,category_id,title,body,status,views_count,replies_count,last_reply_at,created_at,updated_at,cover_image_url,cover_delete_url,is_official,author_name';
const REPLY_COLUMNS = 'id,discussion_id,parent_id,author_name,body,status,is_official,created_at,edited_at';

function assertForumPermission(session: StudioSession): void {
  if (!hasDashboardPermission(session, 'forum')) throw forbidden('This needs the forum permission.');
}

function bodyObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the Forum changes as an object.');
  }
  return body as Record<string, unknown>;
}

function routeId(value: string, label: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound(`${label} not found.`); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound(`${label} not found.`);
  return id;
}

function idField(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(value.trim())) {
    throw badRequest(`${field} must be a valid identifier.`);
  }
  return value.trim();
}

function normalizeInput(
  body: unknown,
  fields: Record<string, string[]>,
): Record<string, unknown> {
  const input = bodyObject(body);
  const normalized: Record<string, unknown> = {};
  for (const [field, aliases] of Object.entries(fields)) {
    const alias = aliases.find((key) => hasOwn(input, key));
    if (alias) normalized[field] = input[alias];
  }
  return normalized;
}

const CATEGORY_FIELDS: Record<string, string[]> = {
  title: ['title'],
  slug: ['slug'],
  description: ['description'],
  position: ['position'],
  locked: ['locked', 'isLocked', 'is_locked'],
};
const DISCUSSION_FIELDS: Record<string, string[]> = {
  categoryId: ['categoryId', 'category_id'],
  title: ['title'],
  body: ['body'],
  authorName: ['authorName', 'author_name'],
  status: ['status'],
  official: ['official', 'isOfficial', 'is_official'],
  coverImageUrl: ['coverImageUrl', 'cover_image_url'],
  coverDeleteUrl: ['coverDeleteUrl', 'cover_delete_url'],
};
const REPLY_FIELDS: Record<string, string[]> = {
  discussionId: ['discussionId', 'discussion_id'],
  parentId: ['parentId', 'parent_id'],
  body: ['body'],
  authorName: ['authorName', 'author_name'],
  status: ['status'],
  official: ['official', 'isOfficial', 'is_official'],
};

function textField(
  input: Record<string, unknown>,
  field: string,
  maxLength: number,
  required = false,
  collapse = true,
): string {
  const raw = input[field];
  if (raw === undefined || raw === null) {
    if (required) throw badRequest(`${field} is required.`);
    return '';
  }
  if (typeof raw !== 'string') throw badRequest(`${field} must be text.`);
  const value = nfc(raw);
  if (value.length > maxLength) throw badRequest(`${field} is too long.`);
  if (required && !value) throw badRequest(`${field} cannot be empty.`);
  return collapse ? value.replace(/\s+/g, ' ') : value;
}

function urlField(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
  const clean = nfc(value);
  if (!clean) return '';
  if (clean.length > 2048) throw badRequest(`${field} is too long.`);
  try {
    const url = new URL(clean);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('Unsupported URL');
    }
  } catch {
    throw badRequest(`${field} must be an HTTP(S) URL without credentials.`);
  }
  return clean;
}

function booleanField(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'boolean') throw badRequest('A Forum flag must be true or false.');
  return value;
}

function numberField(value: unknown, field: string): number {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > 1_000_000) {
    throw badRequest(`${field} must be a whole number between 0 and 1,000,000.`);
  }
  return value;
}

function discussionStatus(value: unknown): StudioForumDiscussionStatus {
  const status = value === undefined || value === null || value === '' ? 'Publish' : value;
  if (!DISCUSSION_STATUSES.includes(status as StudioForumDiscussionStatus)) {
    throw badRequest('status must be Draft, Publish, or Unpublish.');
  }
  return status as StudioForumDiscussionStatus;
}

function replyStatus(value: unknown): StudioForumReplyStatus {
  const status = value === undefined || value === null || value === '' ? 'Publish' : value;
  if (!REPLY_STATUSES.includes(status as StudioForumReplyStatus)) {
    throw badRequest('status must be Publish, Unpublish, or Removed.');
  }
  return status as StudioForumReplyStatus;
}

function discussionTitle(value: unknown): string {
  const title = textField({ title: value }, 'title', 160, true);
  if (Array.from(title).length < 4) throw badRequest('The discussion title must contain at least 4 characters.');
  return title;
}

function discussionBody(value: unknown): string {
  const body = textField({ body: value }, 'body', 20_000, true, false);
  const visibleLength = Array.from(plainText(body, null)).length;
  if (!visibleLength) throw badRequest('The discussion body cannot be empty.');
  if (visibleLength > 8000) throw badRequest('The discussion body must contain at most 8,000 visible characters.');
  return body;
}

function replyBody(value: unknown): string {
  const body = textField({ body: value }, 'body', 10_000, true, false);
  const visibleLength = Array.from(plainText(body, null)).length;
  if (!visibleLength) throw badRequest('The reply body cannot be empty.');
  if (visibleLength > 4000) throw badRequest('The reply body must contain at most 4,000 visible characters.');
  return body;
}

function slugify(value: string): string {
  const clean = value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '');
}

function toCategory(row: ForumCategoryRow): StudioForumCategory {
  return {
    id: row.id,
    slug: nfc(row.slug),
    title: nfc(row.title),
    description: nfc(row.description),
    position: Number(row.position) || 0,
    locked: Boolean(row.is_locked),
    createdAt: row.created_at || '',
  };
}

function toDiscussionSummary(row: ForumDiscussionRow, categoryTitle: string): StudioForumDiscussionSummary {
  return {
    id: row.id,
    categoryId: row.category_id || '',
    categoryTitle,
    title: nfc(row.title),
    excerpt: plainText(row.body, 180),
    authorName: nfc(row.author_name),
    status: (row.status || 'Draft') as StudioForumDiscussionStatus,
    official: Boolean(row.is_official),
    coverImageUrl: row.cover_image_url || '',
    viewsCount: Number(row.views_count) || 0,
    repliesCount: Number(row.replies_count) || 0,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
    lastReplyAt: row.last_reply_at || '',
  };
}

function toDiscussion(row: ForumDiscussionRow, categoryTitle: string): StudioForumDiscussion {
  return {
    ...toDiscussionSummary(row, categoryTitle),
    body: row.body || '',
    coverDeleteUrl: row.cover_delete_url || '',
  };
}

function toReplySummary(
  row: ForumReplyRow,
  discussionTitle: string,
  reactions: StudioForumReactionCounts,
): StudioForumReplySummary {
  return {
    id: row.id,
    discussionId: row.discussion_id || '',
    discussionTitle,
    parentId: row.parent_id || '',
    authorName: nfc(row.author_name),
    status: (row.status || 'Removed') as StudioForumReplyStatus,
    official: Boolean(row.is_official),
    excerpt: plainText(row.body, 180),
    createdAt: row.created_at || '',
    editedAt: row.edited_at || '',
    ...reactions,
  };
}

function toReply(
  row: ForumReplyRow,
  discussionTitle: string,
  reactions: StudioForumReactionCounts,
): StudioForumReply {
  return { ...toReplySummary(row, discussionTitle, reactions), body: row.body || '' };
}

async function readAllRows<T>(
  db: Db,
  table: string,
  select: string,
  order: string,
  session: StudioSession,
  filters?: Record<string, string>,
): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<T>(table, {
      select,
      order,
      filters,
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
  return rows;
}

function addReactions(
  target: Map<string, StudioForumReactionCounts>,
  rows: ForumReactionRow[],
): Map<string, StudioForumReactionCounts> {
  for (const row of rows) {
    const current = target.get(row.reply_id) || { ...EMPTY_REACTIONS };
    if (row.kind === 'like') current.likeCount += 1;
    else if (row.kind === 'dislike') current.dislikeCount += 1;
    else if (row.kind === 'agree') current.agreeCount += 1;
    target.set(row.reply_id, current);
  }
  return target;
}

async function reactionCounts(
  db: Db,
  session: StudioSession,
  replyId?: string,
): Promise<Map<string, StudioForumReactionCounts>> {
  const rows = await readAllRows<ForumReactionRow>(
    db,
    'forum_reactions',
    'reply_id,kind',
    'reply_id.asc,kind.asc',
    session,
    replyId ? { reply_id: `eq.${replyId}` } : undefined,
  );
  return addReactions(new Map(), rows);
}

async function categoryRow(db: Db, id: string, session: StudioSession): Promise<ForumCategoryRow> {
  const { rows } = await db.select<ForumCategoryRow>('forum_categories', {
    select: CATEGORY_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows[0]) throw badRequest('Choose a valid Forum category.');
  return rows[0];
}

async function discussionRow(db: Db, id: string, session: StudioSession): Promise<ForumDiscussionRow> {
  const { rows } = await db.select<ForumDiscussionRow>('forum_discussions', {
    select: DISCUSSION_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows[0]) throw notFound('Discussion not found.');
  return rows[0];
}

async function replyRow(db: Db, id: string, session: StudioSession): Promise<ForumReplyRow> {
  const { rows } = await db.select<ForumReplyRow>('forum_replies', {
    select: REPLY_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows[0]) throw notFound('Reply not found.');
  return rows[0];
}

export async function listStudioForum(db: Db, session: StudioSession): Promise<StudioForumPayload> {
  assertForumPermission(session);
  const [categoryRows, discussionRows, replyRows, reactionRows] = await Promise.all([
    readAllRows<ForumCategoryRow>(db, 'forum_categories', CATEGORY_COLUMNS, 'position.asc,title.asc,id.asc', session),
    readAllRows<ForumDiscussionRow>(db, 'forum_discussions', DISCUSSION_COLUMNS, 'created_at.desc,id.asc', session),
    readAllRows<ForumReplyRow>(db, 'forum_replies', REPLY_COLUMNS, 'created_at.desc,id.asc', session),
    readAllRows<ForumReactionRow>(db, 'forum_reactions', 'reply_id,kind', 'reply_id.asc,kind.asc', session),
  ]);
  const reactions = addReactions(new Map(), reactionRows);
  const categoryTitles = new Map(categoryRows.map((row) => [row.id, nfc(row.title)]));
  const discussionTitles = new Map(discussionRows.map((row) => [row.id, nfc(row.title)]));
  const discussionCounts = new Map<string, number>();
  for (const row of discussionRows) {
    discussionCounts.set(row.category_id || '', (discussionCounts.get(row.category_id || '') || 0) + 1);
  }

  const categories = categoryRows.map((row) => ({
    ...toCategory(row),
    discussionCount: discussionCounts.get(row.id) || 0,
  }));
  const discussions = discussionRows.map((row) =>
    toDiscussionSummary(row, categoryTitles.get(row.category_id || '') || 'Unknown category'));
  const replies = replyRows.map((row) =>
    toReplySummary(row, discussionTitles.get(row.discussion_id || '') || 'Unknown discussion', reactions.get(row.id) || EMPTY_REACTIONS));

  return {
    categories,
    discussions,
    replies,
    totals: {
      categories: categories.length,
      discussions: discussions.length,
      publishedDiscussions: discussions.filter((row) => row.status === 'Publish').length,
      pendingDiscussions: discussions.filter((row) => row.status === 'Draft').length,
      hiddenDiscussions: discussions.filter((row) => row.status === 'Unpublish').length,
      replies: replies.length,
      visibleReplies: replies.filter((row) => row.status === 'Publish').length,
      reactions: [...reactions.values()].reduce((sum, row) => sum + row.likeCount + row.dislikeCount + row.agreeCount, 0),
    },
  };
}

export async function getStudioForumDiscussion(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<StudioForumDiscussion> {
  assertForumPermission(session);
  const row = await discussionRow(db, routeId(value, 'Discussion'), session);
  const category = await categoryRow(db, row.category_id || '', session);
  return toDiscussion(row, nfc(category.title));
}

export async function getStudioForumReply(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<StudioForumReply> {
  assertForumPermission(session);
  const id = routeId(value, 'Reply');
  const row = await replyRow(db, id, session);
  const discussion = await discussionRow(db, row.discussion_id || '', session);
  const reactions = await reactionCounts(db, session, id);
  return toReply(row, nfc(discussion.title), reactions.get(id) || EMPTY_REACTIONS);
}

function categoryValues(input: Record<string, unknown>): Record<string, unknown> {
  const title = textField(input, 'title', 120, true);
  const suppliedSlug = textField(input, 'slug', 180);
  const slug = slugify(suppliedSlug || title);
  if (!slug) throw badRequest('The category title must contain a letter or number.');
  return {
    title,
    slug,
    description: textField(input, 'description', 1000, false, false),
    position: numberField(input.position, 'position'),
    is_locked: booleanField(input.locked),
  };
}

function discussionValues(input: Record<string, unknown>, defaultAuthor: string | null): Record<string, unknown> {
  const authorName = textField(input, 'authorName', 160);
  return {
    category_id: idField(input.categoryId, 'categoryId'),
    title: discussionTitle(input.title),
    body: discussionBody(input.body),
    status: discussionStatus(input.status),
    is_official: booleanField(input.official),
    cover_image_url: urlField(input.coverImageUrl, 'coverImageUrl'),
    cover_delete_url: urlField(input.coverDeleteUrl, 'coverDeleteUrl'),
    author_name: authorName || defaultAuthor || '',
  };
}

function replyValues(input: Record<string, unknown>, defaultAuthor: string | null): Record<string, unknown> {
  const authorName = textField(input, 'authorName', 160);
  return {
    discussion_id: idField(input.discussionId, 'discussionId'),
    parent_id: input.parentId ? idField(input.parentId, 'parentId') : null,
    body: replyBody(input.body),
    status: replyStatus(input.status),
    is_official: booleanField(input.official),
    author_name: authorName || defaultAuthor || '',
  };
}

function discussionRowInput(row: ForumDiscussionRow): Record<string, unknown> {
  return {
    categoryId: row.category_id || '',
    title: nfc(row.title),
    body: row.body || '',
    authorName: nfc(row.author_name),
    status: row.status || 'Draft',
    official: Boolean(row.is_official),
    coverImageUrl: row.cover_image_url || '',
    coverDeleteUrl: row.cover_delete_url || '',
  };
}

function replyRowInput(row: ForumReplyRow): Record<string, unknown> {
  return {
    discussionId: row.discussion_id || '',
    parentId: row.parent_id || '',
    body: row.body || '',
    authorName: nfc(row.author_name),
    status: row.status || 'Removed',
    official: Boolean(row.is_official),
  };
}

function duplicateCategory(cause: unknown): never {
  if (cause instanceof ApiError && cause.status === 409 && cause.code === '23505') {
    throw new ApiError(409, 'forum_category_exists', 'That Forum category slug is already in use.');
  }
  throw cause;
}

export async function createStudioForumCategory(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumCategory> {
  assertForumPermission(session);
  const values = categoryValues(normalizeInput(body, CATEGORY_FIELDS));
  const existing = await db.select<{ id: string }>('forum_categories', {
    select: 'id', filters: { slug: `eq.${values.slug}` }, limit: 1, session: session.sid,
  });
  if (existing.rows.length) throw new ApiError(409, 'forum_category_exists', 'That Forum category slug is already in use.');
  let inserted: Record<string, unknown>[];
  try {
    inserted = await db.insert('forum_categories', values, session.sid, true);
  } catch (cause) {
    duplicateCategory(cause);
  }
  const row = inserted[0] as unknown as ForumCategoryRow | undefined;
  if (!row) throw notFound('The new Forum category could not be loaded.');
  return toCategory(row);
}

export async function updateStudioForumCategory(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumCategory> {
  assertForumPermission(session);
  const id = routeId(value, 'Category');
  const currentResult = await db.select<ForumCategoryRow>('forum_categories', {
    select: CATEGORY_COLUMNS, filters: { id: `eq.${id}` }, limit: 1, session: session.sid,
  });
  const current = currentResult.rows[0];
  if (!current) throw notFound('Category not found.');
  const input = normalizeInput(body, CATEGORY_FIELDS);
  if (!Object.keys(input).length) throw badRequest('No Forum category changes were supplied.');
  const currentInput: Record<string, unknown> = {
    title: nfc(current.title), slug: nfc(current.slug), description: nfc(current.description),
    position: Number(current.position) || 0, locked: Boolean(current.is_locked),
  };
  const values = categoryValues({ ...currentInput, ...input });
  if (values.slug !== currentInput.slug) {
    const existing = await db.select<{ id: string }>('forum_categories', {
      select: 'id', filters: { slug: `eq.${values.slug}`, id: `neq.${id}` }, limit: 1, session: session.sid,
    });
    if (existing.rows.length) throw new ApiError(409, 'forum_category_exists', 'That Forum category slug is already in use.');
  }
  let updated: Record<string, unknown>[];
  try {
    updated = await db.patch('forum_categories', { id: `eq.${id}` }, values, session.sid, true);
  } catch (cause) {
    duplicateCategory(cause);
  }
  const row = updated[0] as unknown as ForumCategoryRow | undefined;
  if (!row) throw notFound('Category not found or could not be updated.');
  return toCategory(row);
}

export async function deleteStudioForumCategory(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string }> {
  assertForumPermission(session);
  const id = routeId(value, 'Category');
  const removed = await db.remove('forum_categories', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Category not found or already deleted.');
  return { ok: true, id };
}

export async function createStudioForumDiscussion(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumDiscussion> {
  assertForumPermission(session);
  const input = normalizeInput(body, DISCUSSION_FIELDS);
  // Omitting the flag retains the legacy staff-insert default; an explicit
  // false is still honored by the correction below.
  const values = discussionValues({
    ...input,
    official: hasOwn(input, 'official') ? input.official : true,
  }, session.user.name);
  const category = await categoryRow(db, String(values.category_id), session);
  const desiredStatus = values.status as StudioForumDiscussionStatus;
  // The legacy dashboard trigger marks every staff insert official. For an
  // explicitly unofficial post, insert as a draft first so no public insert or
  // notification can happen before the final flags are applied.
  const insertValues = values.is_official === false ? { ...values, status: 'Draft' } : values;
  const inserted = await db.insert('forum_discussions', insertValues, session.sid, true);
  let row = inserted[0] as unknown as ForumDiscussionRow | undefined;
  if (!row) throw notFound('The new discussion could not be loaded.');

  const needsStatus = row.status !== desiredStatus;
  if (Boolean(row.is_official) !== values.is_official || needsStatus) {
    const correction: Record<string, unknown> = { is_official: values.is_official };
    if (needsStatus) correction.status = desiredStatus;
    const corrected = await db.patch('forum_discussions', { id: `eq.${row.id}` }, correction, session.sid, true);
    row = corrected[0] as unknown as ForumDiscussionRow | undefined;
    if (!row) throw notFound('The new discussion could not be updated.');
  }
  return toDiscussion(row, nfc(category.title));
}

export async function updateStudioForumDiscussion(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumDiscussion> {
  assertForumPermission(session);
  const id = routeId(value, 'Discussion');
  const current = await discussionRow(db, id, session);
  const input = normalizeInput(body, DISCUSSION_FIELDS);
  if (!Object.keys(input).length) throw badRequest('No discussion changes were supplied.');
  const merged = { ...discussionRowInput(current), ...input };
  if (hasOwn(input, 'coverImageUrl') && !hasOwn(input, 'coverDeleteUrl')) {
    const nextCover = urlField(input.coverImageUrl, 'coverImageUrl');
    if (nextCover !== (current.cover_image_url || '')) merged.coverDeleteUrl = '';
  }
  const values = discussionValues(merged, null);
  const category = await categoryRow(db, String(values.category_id), session);
  const updated = await db.patch('forum_discussions', { id: `eq.${id}` }, values, session.sid, true);
  const row = updated[0] as unknown as ForumDiscussionRow | undefined;
  if (!row) throw notFound('Discussion not found or could not be updated.');
  return toDiscussion(row, nfc(category.title));
}

export async function deleteStudioForumDiscussion(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string }> {
  assertForumPermission(session);
  const id = routeId(value, 'Discussion');
  const removed = await db.remove('forum_discussions', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Discussion not found or already deleted.');
  return { ok: true, id };
}

export async function createStudioForumReply(
  db: Db,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumReply> {
  assertForumPermission(session);
  const input = normalizeInput(body, REPLY_FIELDS);
  const discussionId = idField(input.discussionId, 'discussionId');
  const discussion = await discussionRow(db, discussionId, session);
  let parentId = '';
  if (input.parentId) {
    const parent = await replyRow(db, idField(input.parentId, 'parentId'), session);
    if (parent.discussion_id !== discussionId) throw badRequest('The parent reply belongs to a different discussion.');
    // Match the public Forum's one-level indentation.
    parentId = parent.parent_id || parent.id;
  }
  const values = replyValues({ ...input, discussionId, parentId }, session.user.name);
  const inserted = await db.insert('forum_replies', values, session.sid, true);
  const row = inserted[0] as unknown as ForumReplyRow | undefined;
  if (!row) throw notFound('The new reply could not be loaded.');
  return toReply(row, nfc(discussion.title), EMPTY_REACTIONS);
}

export async function updateStudioForumReply(
  db: Db,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioForumReply> {
  assertForumPermission(session);
  const id = routeId(value, 'Reply');
  const current = await replyRow(db, id, session);
  const input = normalizeInput(body, REPLY_FIELDS);
  if (hasOwn(input, 'discussionId') || hasOwn(input, 'parentId')) {
    throw badRequest('A reply cannot be moved to another discussion or parent. Create a new reply instead.');
  }
  if (!Object.keys(input).length) throw badRequest('No reply changes were supplied.');
  const values = replyValues({ ...replyRowInput(current), ...input }, null);
  const updated = await db.patch('forum_replies', { id: `eq.${id}` }, values, session.sid, true);
  const row = updated[0] as unknown as ForumReplyRow | undefined;
  if (!row) throw notFound('Reply not found or could not be updated.');
  const discussion = await discussionRow(db, String(values.discussion_id), session);
  const reactions = await reactionCounts(db, session, id);
  return toReply(row, nfc(discussion.title), reactions.get(id) || EMPTY_REACTIONS);
}

export async function deleteStudioForumReply(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string }> {
  assertForumPermission(session);
  const id = routeId(value, 'Reply');
  const removed = await db.remove('forum_replies', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Reply not found or already deleted.');
  return { ok: true, id };
}

export async function clearStudioForumReactions(
  db: Db,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; replyId: string; deleted: number }> {
  assertForumPermission(session);
  const id = routeId(value, 'Reply');
  await replyRow(db, id, session);
  // Only the count crosses the API boundary; reactor keys and user IDs stay private.
  const removed = await db.remove('forum_reactions', { reply_id: `eq.${id}` }, session.sid, true);
  return { ok: true, replyId: id, deleted: removed.length };
}
