import type { Db } from './db.js';
import { readKey, type Env } from './env.js';
import { badRequest, forbidden, notFound } from './errors.js';
import { nfc, plainText } from './format.js';
import { hasDashboardPermission, type StudioSession } from './studio.js';
import { parseYouTubeUrl } from '../shared/youtube.js';

export type StudioMusicStatus = 'Pending' | 'Published' | 'Rejected';
export type StudioMusicFileProvider = 'url' | 'supabase-storage';

export interface StudioMusicTrack {
  id: string;
  title: string;
  bnTitle: string;
  artist: string;
  bnArtist: string;
  album: string;
  bnAlbum: string;
  genre: string;
  description: string;
  lyrics: string;
  videoLink: string;
  thumbnailUrl: string;
  thumbnailMeta: Record<string, unknown>;
  artistImage: string;
  artistDescription: string;
  albumImage: string;
  albumDescription: string;
  audioUrl: string;
  fileProvider: StudioMusicFileProvider;
  fileStoragePath: string;
  fileSizeMb: number;
  durationSeconds: number;
  sortOrder: number;
  status: StudioMusicStatus;
  uploaderName: string;
  loveCount: number;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudioMusicOption {
  value: string;
  bnValue: string;
  image: string;
  description: string;
}

export interface StudioMusicOptions {
  artists: StudioMusicOption[];
  albums: StudioMusicOption[];
  categories: StudioMusicOption[];
}

interface StudioMusicRow {
  id: string;
  title?: string | null;
  bn_title?: string | null;
  artist?: string | null;
  bn_artist?: string | null;
  album?: string | null;
  bn_album?: string | null;
  genre?: string | null;
  description?: string | null;
  lyrics?: string | null;
  video_link?: string | null;
  thumbnail_url?: string | null;
  imgbb_delete_url?: string | null;
  image_meta?: Record<string, unknown> | null;
  artist_image?: string | null;
  artist_description?: string | null;
  album_image?: string | null;
  album_description?: string | null;
  audio_url?: string | null;
  file_provider?: string | null;
  file_storage_path?: string | null;
  file_size_mb?: number | string | null;
  duration_seconds?: number | string | null;
  sort_order?: number | string | null;
  status?: string | null;
  uploader_name?: string | null;
  love_count?: number | string | null;
  views_count?: number | string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

const MUSIC_STATUSES: StudioMusicStatus[] = ['Pending', 'Published', 'Rejected'];
const MUSIC_COLUMNS = [
  'id', 'title', 'bn_title', 'artist', 'bn_artist', 'album', 'bn_album', 'genre',
  'description', 'lyrics', 'video_link', 'thumbnail_url', 'imgbb_delete_url', 'image_meta',
  'artist_image', 'artist_description', 'album_image', 'album_description', 'audio_url',
  'file_provider', 'file_storage_path', 'file_size_mb', 'duration_seconds', 'sort_order',
  'status', 'uploader_name', 'love_count', 'views_count', 'created_at', 'updated_at',
].join(',');
const MUSIC_OPTION_COLUMNS = 'artist,bn_artist,artist_image,artist_description,album,bn_album,album_image,album_description,genre,thumbnail_url';
const CATEGORY_OPTION_COLUMNS = 'id,title,sub_title,thumbnail';
const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

interface StudioMusicOptionRow {
  artist?: string | null;
  bn_artist?: string | null;
  artist_image?: string | null;
  artist_description?: string | null;
  album?: string | null;
  bn_album?: string | null;
  album_image?: string | null;
  album_description?: string | null;
  genre?: string | null;
  thumbnail_url?: string | null;
}

interface StudioCategoryOptionRow {
  id: string;
  title?: string | null;
  sub_title?: string | null;
  thumbnail?: string | null;
}

/** Browser field names and the database aliases accepted by the old dashboard. */
const fieldAliases: Record<string, string> = {
  title: 'title',
  bnTitle: 'bnTitle', bn_title: 'bnTitle',
  artist: 'artist',
  bnArtist: 'bnArtist', bn_artist: 'bnArtist',
  album: 'album',
  bnAlbum: 'bnAlbum', bn_album: 'bnAlbum',
  genre: 'genre',
  description: 'description',
  lyrics: 'lyrics',
  videoLink: 'videoLink', video_link: 'videoLink',
  thumbnailUrl: 'thumbnailUrl', thumbnail_url: 'thumbnailUrl',
  imgbbDeleteUrl: 'imgbbDeleteUrl', imgbb_delete_url: 'imgbbDeleteUrl',
  thumbnailMeta: 'thumbnailMeta', imageMeta: 'thumbnailMeta', image_meta: 'thumbnailMeta',
  artistImage: 'artistImage', artist_image: 'artistImage',
  artistDescription: 'artistDescription', artist_description: 'artistDescription',
  albumImage: 'albumImage', album_image: 'albumImage',
  albumDescription: 'albumDescription', album_description: 'albumDescription',
  audioUrl: 'audioUrl', audio_url: 'audioUrl',
  fileProvider: 'fileProvider', file_provider: 'fileProvider',
  fileStoragePath: 'fileStoragePath', file_storage_path: 'fileStoragePath',
  fileSizeMb: 'fileSizeMb', file_size_mb: 'fileSizeMb',
  durationSeconds: 'durationSeconds', duration_seconds: 'durationSeconds',
  sortOrder: 'sortOrder', sort_order: 'sortOrder',
  status: 'status',
};
const musicFieldNames = [...new Set(Object.values(fieldAliases))];

function assertMusicPermission(session: StudioSession): void {
  if (!hasDashboardPermission(session, 'music')) throw forbidden('This needs the music permission.');
}

function bodyObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the music changes as an object.');
  }
  return body as Record<string, unknown>;
}

function musicId(value: string): string {
  let id = '';
  try { id = decodeURIComponent(value).trim(); } catch { throw notFound('Track not found.'); }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw notFound('Track not found.');
  return id;
}

function statusValue(value: unknown): StudioMusicStatus {
  return MUSIC_STATUSES.includes(value as StudioMusicStatus) ? value as StudioMusicStatus : 'Published';
}

function fileProviderValue(value: unknown): StudioMusicFileProvider {
  return value === 'supabase-storage' ? 'supabase-storage' : 'url';
}

function objectMeta(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function toStudioMusic(row: StudioMusicRow): StudioMusicTrack {
  return {
    id: row.id,
    title: nfc(row.title),
    bnTitle: nfc(row.bn_title),
    artist: nfc(row.artist),
    bnArtist: nfc(row.bn_artist),
    album: nfc(row.album),
    bnAlbum: nfc(row.bn_album),
    genre: nfc(row.genre),
    description: nfc(row.description),
    lyrics: nfc(row.lyrics),
    videoLink: row.video_link || '',
    thumbnailUrl: row.thumbnail_url || '',
    thumbnailMeta: objectMeta(row.image_meta),
    artistImage: row.artist_image || '',
    artistDescription: nfc(row.artist_description),
    albumImage: row.album_image || '',
    albumDescription: nfc(row.album_description),
    audioUrl: row.audio_url || '',
    fileProvider: fileProviderValue(row.file_provider),
    fileStoragePath: row.file_storage_path || '',
    fileSizeMb: Number(row.file_size_mb) || 0,
    durationSeconds: Number(row.duration_seconds) || 0,
    sortOrder: Number(row.sort_order) || 0,
    status: statusValue(row.status),
    uploaderName: nfc(row.uploader_name),
    loveCount: Number(row.love_count) || 0,
    viewsCount: Number(row.views_count) || 0,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/** The complete current editable shape, used to make partial updates safe. */
function rowInput(row: StudioMusicRow): Record<string, unknown> {
  return {
    title: nfc(row.title),
    bnTitle: nfc(row.bn_title),
    artist: nfc(row.artist),
    bnArtist: nfc(row.bn_artist),
    album: nfc(row.album),
    bnAlbum: nfc(row.bn_album),
    genre: nfc(row.genre),
    description: nfc(row.description),
    lyrics: nfc(row.lyrics),
    videoLink: row.video_link || '',
    thumbnailUrl: row.thumbnail_url || '',
    imgbbDeleteUrl: row.imgbb_delete_url || '',
    thumbnailMeta: objectMeta(row.image_meta),
    artistImage: row.artist_image || '',
    artistDescription: nfc(row.artist_description),
    albumImage: row.album_image || '',
    albumDescription: nfc(row.album_description),
    audioUrl: row.audio_url || '',
    fileProvider: fileProviderValue(row.file_provider),
    fileStoragePath: row.file_storage_path || '',
    fileSizeMb: Number(row.file_size_mb) || 0,
    durationSeconds: Number(row.duration_seconds) || 0,
    sortOrder: Number(row.sort_order) || 0,
    status: statusValue(row.status),
  };
}

function normalizeMusicInput(input: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const field of musicFieldNames) {
    const alias = Object.keys(fieldAliases).find((key) => fieldAliases[key] === field && hasOwn(input, key));
    if (alias) normalized[field] = input[alias];
  }
  return normalized;
}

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

function urlField(value: unknown, field: string, required = false): string {
  if (value === undefined || value === null) {
    if (required) throw badRequest(`${field} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text.`);
  const clean = nfc(value);
  if (!clean) {
    if (required) throw badRequest(`${field} cannot be empty.`);
    return '';
  }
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

function youtubeField(value: unknown): string {
  const clean = urlField(value, 'videoLink');
  if (clean && !parseYouTubeUrl(clean)) {
    throw badRequest('videoLink must be a valid YouTube video URL.');
  }
  return clean;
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
  if (typeof value !== 'object' || Array.isArray(value)) throw badRequest('thumbnailMeta must be an object.');
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length > 32_768) throw badRequest('thumbnailMeta is too large.');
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
    || !/\.(mp3|m4a|aac|ogg|wav|flac|webm|mp4)$/i.test(clean)
  ) {
    throw badRequest('fileStoragePath must be a safe audio path in the music bucket.');
  }
  return clean;
}

function publicMusicUrl(env: Env, path: string): string {
  const encoded = path.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${env.supabaseUrl}/storage/v1/object/public/music/${encoded}`;
}

/** Validate and normalize only fields that editors are allowed to change. */
function musicValues(input: Record<string, unknown>, env: Env): Record<string, unknown> {
  const title = textField(input, 'title', 250, true);
  const storagePath = storagePathField(input.fileStoragePath);
  let fileProvider: StudioMusicFileProvider;
  if (input.fileProvider === undefined || input.fileProvider === null || input.fileProvider === '') {
    fileProvider = storagePath ? 'supabase-storage' : 'url';
  } else if (input.fileProvider === 'url' || input.fileProvider === 'supabase-storage') {
    fileProvider = input.fileProvider;
  } else {
    throw badRequest('fileProvider must be url or supabase-storage.');
  }
  if (fileProvider === 'url' && storagePath) {
    throw badRequest('A URL track cannot also have a Supabase storage path.');
  }
  if (fileProvider === 'supabase-storage' && !storagePath) {
    throw badRequest('Choose an audio upload or provide a storage path.');
  }

  // A Storage row's public URL is derived from its path. Never trust a caller
  // supplied audio_url when the file provider is supabase-storage.
  const audioUrl = fileProvider === 'url' ? urlField(input.audioUrl, 'audioUrl', true) : '';
  const fileSizeMb = numberField(input.fileSizeMb, 'fileSizeMb', false, 999_999);
  if (fileProvider === 'supabase-storage' && fileSizeMb > 32) {
    throw badRequest('Supabase audio uploads must be no larger than 32 MB.');
  }
  const status = input.status === undefined || input.status === null || input.status === ''
    ? 'Published'
    : input.status;
  if (!MUSIC_STATUSES.includes(status as StudioMusicStatus)) {
    throw badRequest('status must be Pending, Published, or Rejected.');
  }

  return {
    title,
    bn_title: textField(input, 'bnTitle', 250),
    artist: textField(input, 'artist', 250),
    bn_artist: textField(input, 'bnArtist', 250),
    album: textField(input, 'album', 250),
    bn_album: textField(input, 'bnAlbum', 250),
    genre: textField(input, 'genre', 500),
    description: plainText(textField(input, 'description', 10_000, false, false), null),
    lyrics: textField(input, 'lyrics', 50_000, false, false),
    video_link: youtubeField(input.videoLink),
    thumbnail_url: urlField(input.thumbnailUrl, 'thumbnailUrl'),
    imgbb_delete_url: urlField(input.imgbbDeleteUrl, 'imgbbDeleteUrl'),
    image_meta: metadataField(input.thumbnailMeta),
    artist_image: urlField(input.artistImage, 'artistImage'),
    artist_description: plainText(textField(input, 'artistDescription', 10_000, false, false), null),
    album_image: urlField(input.albumImage, 'albumImage'),
    album_description: plainText(textField(input, 'albumDescription', 10_000, false, false), null),
    audio_url: fileProvider === 'supabase-storage' ? publicMusicUrl(env, storagePath) : audioUrl,
    file_provider: fileProvider,
    file_storage_path: fileProvider === 'supabase-storage' ? storagePath : '',
    file_size_mb: fileSizeMb,
    duration_seconds: numberField(input.durationSeconds, 'durationSeconds', true, 1_000_000),
    sort_order: numberField(input.sortOrder, 'sortOrder', true, 1_000_000),
    status: status as StudioMusicStatus,
  };
}

async function getRow(db: Db, value: string, session: StudioSession): Promise<StudioMusicRow> {
  const id = musicId(value);
  const { rows } = await db.select<StudioMusicRow>('music_tracks', {
    select: MUSIC_COLUMNS,
    filters: { id: `eq.${id}` },
    limit: 1,
    session: session.sid,
  });
  if (!rows.length) throw notFound('Track not found.');
  return rows[0];
}

export async function getStudioMusic(db: Db, value: string, session: StudioSession): Promise<StudioMusicTrack> {
  assertMusicPermission(session);
  return toStudioMusic(await getRow(db, value, session));
}

/** Read every page; the management table must not be capped at 50 rows. */
export async function listStudioMusic(db: Db, session: StudioSession): Promise<StudioMusicTrack[]> {
  assertMusicPermission(session);
  const rows: StudioMusicRow[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<StudioMusicRow>('music_tracks', {
      select: MUSIC_COLUMNS,
      order: 'sort_order.asc.nullslast,created_at.desc,id.asc',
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
  return rows.map(toStudioMusic);
}

function optionKey(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function addMusicOption(
  target: Map<string, StudioMusicOption>,
  value: unknown,
  bnValue: unknown,
  image: unknown,
  description: unknown,
): void {
  const clean = nfc(typeof value === 'string' ? value : '');
  if (!clean) return;
  const key = optionKey(clean);
  const bn = nfc(typeof bnValue === 'string' ? bnValue : '');
  const imageUrl = nfc(typeof image === 'string' ? image : '');
  const descriptionText = nfc(typeof description === 'string' ? description : '');
  const current = target.get(key);
  if (!current) {
    target.set(key, { value: clean, bnValue: bn, image: imageUrl, description: descriptionText });
    return;
  }
  // Keep the first display name, but fill in metadata missing from that row.
  if (!current.bnValue && bn) current.bnValue = bn;
  if (!current.image && imageUrl) current.image = imageUrl;
  if (!current.description && descriptionText) current.description = descriptionText;
}

function sortedMusicOptions(target: Map<string, StudioMusicOption>): StudioMusicOption[] {
  return [...target.values()].sort((left, right) =>
    left.value.localeCompare(right.value, undefined, { sensitivity: 'base' }));
}

async function readAllOptionRows<T>(
  db: Db,
  table: 'music_tracks' | 'categories',
  select: string,
  order: string,
  session: StudioSession,
): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 200;
  let offset = 0;
  while (true) {
    const result = await db.select<T>(table, {
      select,
      order,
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

/** Distinct editor choices and the saved metadata used to autofill the form. */
export async function listStudioMusicOptions(db: Db, session: StudioSession): Promise<StudioMusicOptions> {
  assertMusicPermission(session);
  const [musicRows, categoryRows] = await Promise.all([
    readAllOptionRows<StudioMusicOptionRow>(
      db, 'music_tracks', MUSIC_OPTION_COLUMNS, 'created_at.desc', session,
    ),
    readAllOptionRows<StudioCategoryOptionRow>(
      db, 'categories', CATEGORY_OPTION_COLUMNS, 'title.asc,id.asc', session,
    ),
  ]);
  const artists = new Map<string, StudioMusicOption>();
  const albums = new Map<string, StudioMusicOption>();
  const categories = new Map<string, StudioMusicOption>();

  for (const row of categoryRows) {
    addMusicOption(categories, row.title, '', row.thumbnail, row.sub_title);
  }
  for (const row of musicRows) {
    addMusicOption(artists, row.artist, row.bn_artist, row.artist_image, row.artist_description);
    addMusicOption(albums, row.album, row.bn_album, row.album_image, row.album_description);
    const genres = nfc(row.genre).split(/[,;\n]+/).map((value) => value.trim()).filter(Boolean);
    for (const genre of genres) {
      // A real category keeps its own thumbnail. Only genre-only choices use
      // a track cover as their saved artwork fallback.
      if (!categories.has(optionKey(genre))) {
        addMusicOption(categories, genre, '', row.thumbnail_url, '');
      }
    }
  }

  return {
    artists: sortedMusicOptions(artists),
    albums: sortedMusicOptions(albums),
    categories: sortedMusicOptions(categories),
  };
}

export async function createStudioMusic(
  db: Db,
  env: Env,
  body: unknown,
  session: StudioSession,
): Promise<StudioMusicTrack> {
  assertMusicPermission(session);
  const values = musicValues(normalizeMusicInput(bodyObject(body)), env);
  const inserted = await db.insert('music_tracks', values, session.sid, true);
  const row = inserted[0] as unknown as StudioMusicRow | undefined;
  if (!row || typeof row.id !== 'string') throw notFound('The new track could not be loaded after creation.');
  return toStudioMusic(row);
}

async function removeStoredAudio(env: Env, path: string, session: StudioSession): Promise<boolean> {
  const key = readKey(env);
  if (!key) return false;
  try {
    const response = await fetch(`${env.supabaseUrl}/storage/v1/object/music`, {
      method: 'DELETE',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'x-dashboard-session': session.sid,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [path] }),
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

export async function updateStudioMusic(
  db: Db,
  env: Env,
  value: string,
  body: unknown,
  session: StudioSession,
): Promise<StudioMusicTrack> {
  assertMusicPermission(session);
  const id = musicId(value);
  const input = normalizeMusicInput(bodyObject(body));
  const current = await getRow(db, id, session);
  const merged = rowInput(current);
  let changed = false;
  for (const [field, value] of Object.entries(input)) {
    merged[field] = value;
    changed = true;
  }
  if (!changed) throw badRequest('No music changes were supplied.');

  const values = musicValues(merged, env);
  const updated = await db.patch('music_tracks', { id: `eq.${id}` }, {
    ...values,
    updated_at: new Date().toISOString(),
  }, session.sid, true);
  const row = updated[0] as unknown as StudioMusicRow | undefined;
  if (!row || typeof row.id !== 'string') throw notFound('Track not found or could not be updated.');

  // Replacing an uploaded audio file should not leave the old public object
  // behind. Cleanup is best-effort and never rolls back a successful update.
  const oldPath = current.file_provider === 'supabase-storage' ? nfc(current.file_storage_path) : '';
  const newPath = row.file_provider === 'supabase-storage' ? nfc(row.file_storage_path) : '';
  if (oldPath && oldPath !== newPath) {
    try {
      const safeOldPath = storagePathField(oldPath);
      if (safeOldPath) await removeStoredAudio(env, safeOldPath, session);
    } catch {
      // An invalid legacy path is already unreachable through this API.
    }
  }
  return toStudioMusic(row);
}

export async function deleteStudioMusic(
  db: Db,
  env: Env,
  value: string,
  session: StudioSession,
): Promise<{ ok: true; id: string; storageDeleted: boolean | null }> {
  assertMusicPermission(session);
  const id = musicId(value);
  const current = await getRow(db, id, session);
  const storedPath = current.file_provider === 'supabase-storage' ? nfc(current.file_storage_path) : '';
  let cleanupPath: string | null = null;
  if (storedPath) {
    try { cleanupPath = storagePathField(storedPath); } catch { cleanupPath = null; }
  }

  // Delete the database record first so a Storage outage cannot leave a public
  // track with a missing audio file.
  const removed = await db.remove('music_tracks', { id: `eq.${id}` }, session.sid, true);
  if (!removed.length) throw notFound('Track not found or already deleted.');

  let storageDeleted: boolean | null = null;
  if (storedPath) storageDeleted = cleanupPath ? await removeStoredAudio(env, cleanupPath, session) : false;
  return { ok: true, id, storageDeleted };
}
