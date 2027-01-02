import { ApiError } from './api';
import { uploadCatboxAudio } from './catbox';
import { studioSessionToken } from './studio-api';

export const MUSIC_BUCKET = 'music';
export const MUSIC_MAX_BYTES = 32 * 1024 * 1024;
export const MUSIC_AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'ogg', 'wav', 'flac', 'webm', 'mp4'] as const;

const SUPABASE_URL = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  || 'https://slcpvmpsynkqdozvlsii.supabase.co'
).replace(/\/+$/, '');
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_KEY as string | undefined)
  || 'sb_publishable_jqJACnQHmCMcGjt0kG6Sug_ddknIbAA';

export interface StudioAudioUploadResult {
  path: string;
  publicUrl: string;
  fileProvider: 'url' | 'supabase-storage';
  fileSizeMb: number;
}

function encodedPath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

function extensionFromName(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name.trim());
  const extension = match?.[1]?.toLowerCase() || '';
  return (MUSIC_AUDIO_EXTENSIONS as readonly string[]).includes(extension) ? extension : '';
}

function extensionFromMime(mime: string): string {
  const value = mime.toLowerCase().split(';', 1)[0].trim();
  const extensions: Record<string, string> = {
    'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mpeg3': 'mp3', 'audio/x-mpeg-3': 'mp3', 'audio/x-mp3': 'mp3',
    'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a',
    'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac',
    'audio/webm': 'webm',
  };
  return extensions[value] || '';
}

export function isSafeMusicStoragePath(path: string): boolean {
  if (!path || path.length > 2048 || path.startsWith('/') || path.includes('\\') || path.includes('//')) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(path)) return false;
  if (path.split('/').some((part) => !part || part === '.' || part === '..')) return false;
  const extension = extensionFromName(path);
  return Boolean(extension);
}

export function publicMusicUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${MUSIC_BUCKET}/${encodedPath(path)}`;
}

/** Use an ASCII UUID path so Bengali filenames cannot break Storage URLs. */
export function createMusicStoragePath(fileName: string, date = new Date(), mime = ''): string {
  const id = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${date.getTime()}-${Math.random().toString(36).slice(2)}`;
  const extension = extensionFromName(fileName) || extensionFromMime(mime) || 'mp3';
  return `${date.getUTCFullYear()}/${id}.${extension}`;
}

/** Immediate, user-friendly checks; the bucket enforces the limits again. */
export function audioFileError(file: File): string {
  if (!file.size) return 'The selected audio file is empty.';
  if (file.size > MUSIC_MAX_BYTES) return 'Audio files must be 32 MB or smaller.';
  const hasAudioName = Boolean(extensionFromName(file.name));
  const hasAudioMime = file.type.toLowerCase().startsWith('audio/');
  if (!hasAudioName && !hasAudioMime) return 'Choose an MP3, M4A, AAC, OGG, WAV, FLAC, WebM, or MP4 audio file.';
  return '';
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const message = (payload as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

function contentType(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  const extension = extensionFromName(file.name);
  const types: Record<string, string> = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg',
    wav: 'audio/wav', flac: 'audio/flac', webm: 'audio/webm', mp4: 'audio/mp4',
  };
  return types[extension] || 'audio/mpeg';
}

function roundedFileSizeMb(file: File): number {
  return Math.round((file.size / (1024 * 1024) + Number.EPSILON) * 100) / 100;
}

/** Upload directly to Storage; the dashboard session is checked by Storage RLS. */
async function uploadStudioAudioToSupabase(
  file: File,
  path = createMusicStoragePath(file.name, new Date(), file.type),
): Promise<StudioAudioUploadResult> {
  if (!isSafeMusicStoragePath(path)) throw new ApiError(400, 'The audio storage path is not valid.', 'invalid_audio');
  const token = studioSessionToken();
  if (!token) throw new ApiError(401, 'Sign in to the editorial dashboard to continue.', 'unauthorized');
  const immediateError = audioFileError(file);
  if (immediateError) throw new ApiError(400, immediateError, 'invalid_audio');

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/storage/v1/object/${MUSIC_BUCKET}/${encodedPath(path)}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        'x-dashboard-session': token,
        'x-upsert': 'false',
        'cache-control': 'max-age=3600',
        'content-type': contentType(file),
      },
      body: file,
      credentials: 'omit',
    });
  } catch {
    throw new ApiError(0, 'Supabase Storage could not be reached. Check your connection.', 'network');
  }

  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const nestedStatus = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? Number((payload as { statusCode?: unknown }).statusCode)
      : 0;
    const status = response.status === 400 && Number.isFinite(nestedStatus) && nestedStatus >= 400
      ? nestedStatus
      : response.status;
    const fallback = status === 413
      ? 'The audio exceeds the bucket’s 32 MB limit.'
      : `Audio upload failed (${status}).`;
    const message = errorMessage(payload, fallback);
    if (status === 401) throw new ApiError(401, 'Your Studio session has expired. Sign in again.', 'unauthorized');
    if (status === 403) throw new ApiError(403, 'Your account does not have Music upload permission.', 'forbidden');
    throw new ApiError(status, message, 'storage_error');
  }

  return {
    path,
    publicUrl: publicMusicUrl(path),
    fileProvider: 'supabase-storage',
    fileSizeMb: roundedFileSizeMb(file),
  };
}

/**
 * Try Catbox first, then use the existing authenticated Storage upload. A
 * Catbox result is an external URL, so it has no Storage path or delete URL.
 */
export async function uploadStudioAudio(
  file: File,
  path = createMusicStoragePath(file.name, new Date(), file.type),
): Promise<StudioAudioUploadResult> {
  if (!isSafeMusicStoragePath(path)) throw new ApiError(400, 'The audio storage path is not valid.', 'invalid_audio');
  if (!studioSessionToken()) throw new ApiError(401, 'Sign in to the editorial dashboard to continue.', 'unauthorized');
  const immediateError = audioFileError(file);
  if (immediateError) throw new ApiError(400, immediateError, 'invalid_audio');

  const catbox = await uploadCatboxAudio(file);
  if (catbox) {
    return {
      path: '',
      publicUrl: catbox,
      fileProvider: 'url',
      fileSizeMb: roundedFileSizeMb(file),
    };
  }
  return uploadStudioAudioToSupabase(file, path);
}

/** Best-effort cleanup when Storage succeeded but the track did not save. */
export async function discardStudioAudio(path: string): Promise<boolean> {
  const token = studioSessionToken();
  if (!token || !isSafeMusicStoragePath(path)) return false;
  try {
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${MUSIC_BUCKET}`, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        'x-dashboard-session': token,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [path] }),
      credentials: 'omit',
    });
    return response.ok;
  } catch {
    return false;
  }
}
