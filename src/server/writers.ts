import type { Db } from './db.js';
import { ApiError, badRequest, forbidden, notFound } from './errors.js';
import { nfc } from './format.js';
import { hasDashboardPermission, type StudioSession } from './studio.js';

export interface StudioWriter {
  id: string;
  name: string;
  image: string;
  designation: string;
  description: string;
  verified: boolean;
  location: string;
  createdAt: string;
  updatedAt: string;
}

interface WriterRow {
  id: string;
  title: string | null;
  image: string | null;
  designation: string | null;
  description: string | null;
  is_verified: boolean | null;
  location: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const WRITER_COLUMNS = 'id,title,image,designation,description,is_verified,location,created_at,updated_at';
const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

function assertAuthorsPermission(session: StudioSession): void {
  if (!hasDashboardPermission(session, 'authors')) {
    throw forbidden('This needs the authors permission.');
  }
}

function writerId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('Writer not found.'); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('Writer not found.');
  return id;
}

function toStudioWriter(row: WriterRow): StudioWriter {
  return {
    id: row.id,
    name: nfc(row.title),
    image: row.image || '',
    designation: nfc(row.designation),
    description: nfc(row.description),
    verified: Boolean(row.is_verified),
    location: nfc(row.location),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/** Read every writer page; never rely on a browser-supplied writer list. */
export async function listStudioWriters(db: Db, session: StudioSession): Promise<StudioWriter[]> {
  assertAuthorsPermission(session);
  const rows: WriterRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<WriterRow>('authors', {
      select: WRITER_COLUMNS,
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
  return rows.map(toStudioWriter);
}

export async function getStudioWriter(db: Db, value: string, session: StudioSession): Promise<StudioWriter> {
  assertAuthorsPermission(session);
  const id = writerId(value);
  const { rows } = await db.select<WriterRow>('authors', {
    select: WRITER_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows.length) throw notFound('Writer not found.');
  return toStudioWriter(rows[0]);
}

function textField(
  input: Record<string, unknown>,
  field: string,
  maxLength: number,
  required = false,
): string | undefined {
  if (!hasOwn(input, field)) {
    if (required) throw badRequest(`${field} is required.`);
    return undefined;
  }
  const raw = input[field];
  if (raw === null) {
    if (required) throw badRequest(`${field} cannot be empty.`);
    return '';
  }
  if (typeof raw !== 'string') throw badRequest(`${field} must be text.`);
  const value = field === 'title' ? nfc(raw).replace(/\s+/g, ' ') : nfc(raw);
  if (value.length > maxLength) throw badRequest(`${field} is too long.`);
  if (required && !value) throw badRequest(`${field} cannot be empty.`);
  return value;
}

function imageField(input: Record<string, unknown>): string | undefined {
  const value = textField(input, 'image', 2048);
  if (value === undefined || !value) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Unsupported protocol');
  } catch {
    throw badRequest('image must be an HTTP(S) URL.');
  }
  return value;
}

function writerValues(body: unknown, creating: boolean): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the writer changes as an object.');
  }
  const input = body as Record<string, unknown>;
  const values: Record<string, unknown> = {};
  const title = textField(input, 'title', 200, creating);
  if (title !== undefined) values.title = title;

  for (const [field, maxLength] of [['designation', 500], ['description', 20_000], ['location', 500]] as const) {
    const value = textField(input, field, maxLength);
    if (value !== undefined) values[field] = value;
  }
  const image = imageField(input);
  if (image !== undefined) values.image = image;

  if (hasOwn(input, 'isVerified')) {
    if (typeof input.isVerified !== 'boolean') throw badRequest('isVerified must be true or false.');
    values.is_verified = input.isVerified;
  }
  if (creating && !values.title) throw badRequest('A writer name is required.');
  if (!creating && !Object.keys(values).length) throw badRequest('No writer changes were supplied.');
  return values;
}

export async function createStudioWriter(db: Db, body: unknown, session: StudioSession): Promise<StudioWriter> {
  assertAuthorsPermission(session);
  const values = writerValues(body, true);
  const inserted = await db.insert('authors', {
    title: values.title,
    image: values.image ?? '',
    designation: values.designation ?? '',
    description: values.description ?? '',
    location: values.location ?? '',
    is_verified: values.is_verified ?? false,
    imgbb_delete_url: '',
    image_meta: {},
  }, session.sid, true);
  const id = typeof inserted[0]?.id === 'string' ? inserted[0].id : '';
  if (!id) throw notFound('The new writer could not be loaded after creation.');
  return getStudioWriter(db, id, session);
}

export async function updateStudioWriter(db: Db, value: string, body: unknown, session: StudioSession): Promise<StudioWriter> {
  assertAuthorsPermission(session);
  const id = writerId(value);
  const values = writerValues(body, false);
  const updated = await db.patch('authors', { id: `eq.${id}` }, {
    ...values,
    updated_at: new Date().toISOString(),
  }, session.sid, true);
  if (!updated.length) throw notFound('Writer not found or could not be updated.');
  return getStudioWriter(db, id, session);
}

function writerInUse(): ApiError {
  return new ApiError(
    409,
    'writer_in_use',
    'This writer has linked articles. Reassign those articles before deleting the writer.',
  );
}

export async function deleteStudioWriter(db: Db, value: string, session: StudioSession): Promise<{ ok: true; id: string }> {
  assertAuthorsPermission(session);
  const id = writerId(value);

  // When the session can read the article library, fail before attempting a
  // delete. The foreign key remains the final guard for authors-only sessions.
  let linked: { id: string }[] = [];
  try {
    const result = await db.select<{ id: string }>('blogs', {
      select: 'id',
      filters: { author_id: `eq.${id}` },
      limit: 1,
      session: session.sid,
    });
    linked = result.rows;
  } catch (cause) {
    if (!(cause instanceof ApiError && cause.status === 403)) throw cause;
  }
  if (linked.length) throw writerInUse();

  let removed: Record<string, unknown>[];
  try {
    removed = await db.remove('authors', { id: `eq.${id}` }, session.sid, true);
  } catch (cause) {
    if (cause instanceof ApiError && (cause.code === '23503' || cause.code === 'foreign_key_violation')) {
      throw writerInUse();
    }
    throw cause;
  }
  if (!removed.length) throw notFound('Writer not found or could not be deleted.');
  return { ok: true, id };
}
