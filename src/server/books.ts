import type { Db } from './db.js';
import { readKey, type Env } from './env.js';
import { badRequest, forbidden, notFound } from './errors.js';
import { nfc, plainText } from './format.js';
import { hasDashboardPermission, type StudioSession } from './studio.js';

export type StudioBookFileProvider = 'url' | 'supabase-storage';

export interface StudioBook {
  id: string;
  title: string;
  image: string;
  publishedDate: string;
  fileProvider: StudioBookFileProvider;
  link: string;
  fileStoragePath: string;
  authorOrEditor: string;
  edition: string;
  category: string;
  pageCount: number;
  fileSizeMb: number;
  description: string;
  createdAt: string;
  updatedAt: string;
}

interface StudioBookRow {
  id: string;
  title: string | null;
  image?: string | null;
  imgbb_delete_url?: string | null;
  image_meta?: Record<string, unknown> | null;
  book_published_date?: string | null;
  link?: string | null;
  file_provider?: string | null;
  file_storage_path?: string | null;
  author_or_editor?: string | null;
  edition?: string | null;
  category?: string | null;
  page_count?: number | string | null;
  file_size_mb?: number | string | null;
  description?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

const BOOK_COLUMNS = 'id,title,image,imgbb_delete_url,image_meta,book_published_date,link,file_provider,file_storage_path,author_or_editor,edition,category,page_count,file_size_mb,description,created_at,updated_at';
const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

/** Browser field names and their accepted database aliases. */
const fieldAliases: Record<string, string> = {
  title: 'title',
  image: 'image',
  imgbbDeleteUrl: 'imgbbDeleteUrl',
  imgbb_delete_url: 'imgbbDeleteUrl',
  imageMeta: 'imageMeta',
  image_meta: 'imageMeta',
  publishedDate: 'publishedDate',
  book_published_date: 'publishedDate',
  fileProvider: 'fileProvider',
  file_provider: 'fileProvider',
  link: 'link',
  fileStoragePath: 'fileStoragePath',
  file_storage_path: 'fileStoragePath',
  authorOrEditor: 'authorOrEditor',
  author_or_editor: 'authorOrEditor',
  edition: 'edition',
  category: 'category',
  pageCount: 'pageCount',
  page_count: 'pageCount',
  fileSizeMb: 'fileSizeMb',
  file_size_mb: 'fileSizeMb',
  description: 'description',
};
const bookFieldNames = [...new Set(Object.values(fieldAliases))];

function normalizeBookInput(input: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const field of bookFieldNames) {
    const alias = Object.keys(fieldAliases).find((key) => fieldAliases[key] === field && hasOwn(input, key));
    if (alias) normalized[field] = input[alias];
  }
  return normalized;
}

function assertBooksPermission(session: StudioSession): void {
  if (!hasDashboardPermission(session, 'books')) throw forbidden('This needs the books permission.');
}

function bodyObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the book changes as an object.');
  }
  return body as Record<string, unknown>;
}

function bookId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('Book not found.'); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('Book not found.');
  return id;
}

function toStudioBook(row: StudioBookRow): StudioBook {
  return {
    id: row.id,
    title: nfc(row.title),
    image: row.image || '',
    publishedDate: row.book_published_date || '',
    fileProvider: row.file_provider === 'supabase-storage' ? 'supabase-storage' : 'url',
    link: row.link || '',
    fileStoragePath: row.file_storage_path || '',
    authorOrEditor: nfc(row.author_or_editor),
    edition: nfc(row.edition),
    category: nfc(row.category),
    pageCount: Number(row.page_count) || 0,
    fileSizeMb: Number(row.file_size_mb) || 0,
    description: nfc(row.description),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function rowInput(row: StudioBookRow): Record<string, unknown> {
  return {
    title: nfc(row.title),
    image: row.image || '',
    imgbbDeleteUrl: row.imgbb_delete_url || '',
    imageMeta: row.image_meta && typeof row.image_meta === 'object' && !Array.isArray(row.image_meta) ? row.image_meta : {},
    publishedDate: row.book_published_date || '',
    fileProvider: row.file_provider === 'supabase-storage' ? 'supabase-storage' : 'url',
    link: row.link || '',
    fileStoragePath: row.file_storage_path || '',
    authorOrEditor: nfc(row.author_or_editor),
    edition: nfc(row.edition),
    category: nfc(row.category),
    pageCount: Number(row.page_count) || 0,
    fileSizeMb: Number(row.file_size_mb) || 0,
    description: nfc(row.description),
  };
}

async function getRow(db: Db, value: string, session: StudioSession): Promise<StudioBookRow> {
  const id = bookId(value);
  const { rows } = await db.select<StudioBookRow>('pdf_books', {
    select: BOOK_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows.length) throw notFound('Book not found.');
  return rows[0];
}

export async function getStudioBook(db: Db, value: string, session: StudioSession): Promise<StudioBook> {
  assertBooksPermission(session);
  return toStudioBook(await getRow(db, value, session));
}

/** Read every book page; the management table must not be capped at 50 rows. */
export async function listStudioBooks(db: Db, session: StudioSession): Promise<StudioBook[]> {
  assertBooksPermission(session);
  const rows: StudioBookRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<StudioBookRow>('pdf_books', {
      select: BOOK_COLUMNS,
      order: 'book_published_date.desc.nullslast,id.asc',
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
  return rows.map(toStudioBook);
}

function textField(input: Record<string, unknown>, field: string, maxLength: number, required = false, collapse = true): string {
  const raw = input[field];
  if (raw === undefined || raw === null) {
    if (required) throw badRequest(`${field} is required.`);
    return '';
  }
  if (typeof raw !== 'string') throw badRequest(`${field} must be text.`);
  const value = nfc(raw).trim();
  if (value.length > maxLength) throw badRequest(`${field} is too long.`);
  if (required && !value) throw badRequest(`${field} cannot be empty.`);
  return collapse ? value.replace(/\s+/g, ' ') : value;
}

function urlField(value: unknown, field: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
  const clean = nfc(value);
  if (!clean) return '';
  if (clean.length > 2048) throw badRequest(`${field} is too long.`);
  try {
    const url = new URL(clean);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Unsupported URL');
  } catch {
    throw badRequest(`${field} must be an HTTP(S) URL without credentials.`);
  }
  return clean;
}

function dateField(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest('publishedDate must use YYYY-MM-DD.');
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw badRequest('publishedDate must be a real calendar date.');
  }
  return value;
}

function numberField(value: unknown, field: string, integer: boolean, max: number): number {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw badRequest(`${field} must be a number.`);
  if (value < 0 || value > max || (integer && !Number.isInteger(value))) {
    throw badRequest(`${field} is outside the allowed range.`);
  }
  return integer ? value : Math.round((value + Number.EPSILON) * 100) / 100;
}

function metadataField(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw badRequest('imageMeta must be an object.');
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length > 32_768) throw badRequest('imageMeta is too large.');
  return value as Record<string, unknown>;
}

function storagePathField(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest('fileStoragePath must be text.');
  const clean = nfc(value);
  if (!clean) return '';
  if (
    clean.length > 2048
    || clean.startsWith('/')
    || clean.includes('\\')
    || clean.includes('//')
    || !/^[A-Za-z0-9._/-]+$/.test(clean)
    || clean.split('/').some((part) => !part || part === '.' || part === '..')
    || !/\.pdf$/i.test(clean)
  ) {
    throw badRequest('fileStoragePath must be a safe PDF path in the pdf-books bucket.');
  }
  return clean;
}

function publicBookUrl(env: Env, path: string): string {
  const encoded = path.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${env.supabaseUrl}/storage/v1/object/public/pdf-books/${encoded}`;
}

/** Validate and normalize the complete editable book shape. */
function bookValues(input: Record<string, unknown>, env: Env): Record<string, unknown> {
  const title = textField(input, 'title', 250, true);
  const image = urlField(input.image, 'image');
  const imgbbDeleteUrl = urlField(input.imgbbDeleteUrl, 'imgbbDeleteUrl');
  const imageMeta = metadataField(input.imageMeta);
  const publishedDate = dateField(input.publishedDate);
  const link = urlField(input.link, 'link');
  const storagePath = storagePathField(input.fileStoragePath);

  let fileProvider: StudioBookFileProvider;
  if (input.fileProvider === undefined || input.fileProvider === null || input.fileProvider === '') {
    fileProvider = storagePath ? 'supabase-storage' : 'url';
  } else if (input.fileProvider === 'url' || input.fileProvider === 'supabase-storage') {
    fileProvider = input.fileProvider;
  } else {
    throw badRequest('fileProvider must be url or supabase-storage.');
  }
  if (fileProvider === 'url' && storagePath) {
    throw badRequest('A URL book cannot also have a Supabase storage path.');
  }
  if (fileProvider === 'supabase-storage' && !storagePath) {
    throw badRequest('Choose a PDF upload or provide a storage path.');
  }
  if (fileProvider === 'url' && !link) {
    throw badRequest('Enter the external PDF URL or choose a PDF upload.');
  }

  const fileSizeMb = numberField(input.fileSizeMb, 'fileSizeMb', false, 999_999);
  if (fileProvider === 'supabase-storage' && fileSizeMb > 32) {
    throw badRequest('Supabase PDF uploads must be no larger than 32 MB.');
  }

  return {
    title,
    image,
    imgbb_delete_url: imgbbDeleteUrl,
    image_meta: imageMeta,
    book_published_date: publishedDate,
    link: fileProvider === 'supabase-storage' ? publicBookUrl(env, storagePath) : link,
    file_provider: fileProvider,
    file_storage_path: fileProvider === 'supabase-storage' ? storagePath : '',
    author_or_editor: textField(input, 'authorOrEditor', 250),
    edition: textField(input, 'edition', 200),
    category: textField(input, 'category', 200),
    page_count: numberField(input.pageCount, 'pageCount', true, 1_000_000),
    file_size_mb: fileSizeMb,
    description: plainText(textField(input, 'description', 10_000, false, false), null),
  };
}

export async function createStudioBook(db: Db, env: Env, body: unknown, session: StudioSession): Promise<StudioBook> {
  assertBooksPermission(session);
  const values = bookValues(normalizeBookInput(bodyObject(body)), env);
  const inserted = await db.insert('pdf_books', values, session.sid, true);
  const row = inserted[0] as unknown as StudioBookRow | undefined;
  if (!row || typeof row.id !== 'string') throw notFound('The new book could not be loaded after creation.');
  return toStudioBook(row);
}

export async function updateStudioBook(
  db: Db,
  env: Env,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioBook> {
  assertBooksPermission(session);
  const id = bookId(value);
  const input = normalizeBookInput(bodyObject(body));
  const current = await getRow(db, id, session);
  const merged = rowInput(current);
  let changed = false;
  for (const [field, value] of Object.entries(input)) {
    merged[field] = value;
    changed = true;
  }
  if (!changed) throw badRequest('No book changes were supplied.');

  const values = bookValues(merged, env);
  const updated = await db.patch('pdf_books', { id: `eq.${id}` }, {
    ...values,
    updated_at: new Date().toISOString(),
  }, session.sid, true);
  const row = updated[0] as unknown as StudioBookRow | undefined;
  if (!row || typeof row.id !== 'string') throw notFound('Book not found or could not be updated.');
  return toStudioBook(row);
}

async function removeStoredPdf(env: Env, path: string, session: StudioSession): Promise<boolean> {
  const key = readKey(env);
  if (!key) return false;
  try {
    const response = await fetch(`${env.supabaseUrl}/storage/v1/object/pdf-books`, {
      method: 'DELETE',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'x-dashboard-session': session.sid,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [path] }),
    });
    // A missing object is already in the desired state.
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

/**
 * Delete the record first so a Storage outage cannot leave a public book with a
 * missing PDF. The object cleanup is best-effort and reported to the caller.
 */
export async function deleteStudioBook(
  db: Db,
  env: Env,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string; storageDeleted: boolean | null }> {
  assertBooksPermission(session);
  const id = bookId(value);
  const current = await getRow(db, id, session);
  const storedPath = current.file_provider === 'supabase-storage' ? nfc(current.file_storage_path) : '';
  let cleanupPath: string | null = null;
  if (storedPath) {
    try { cleanupPath = storagePathField(storedPath); } catch { cleanupPath = null; }
  }

  const removed = await db.remove('pdf_books', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Book not found or already deleted.');

  let storageDeleted: boolean | null = null;
  if (storedPath) storageDeleted = cleanupPath ? await removeStoredPdf(env, cleanupPath, session) : false;
  return { ok: true, id, storageDeleted };
}
