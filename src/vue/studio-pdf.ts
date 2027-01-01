import { ApiError } from './api';
import { studioSessionToken } from './studio-api';

export const PDF_BUCKET = 'pdf-books';
export const PDF_MAX_BYTES = 32 * 1024 * 1024;

const SUPABASE_URL = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  || 'https://slcpvmpsynkqdozvlsii.supabase.co'
).replace(/\/+$/, '');
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_KEY as string | undefined)
  || 'sb_publishable_jqJACnQHmCMcGjt0kG6Sug_ddknIbAA';

export interface StudioPdfUploadResult {
  path: string;
  publicUrl: string;
  fileSizeMb: number;
}

function encodedPath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function isSafePdfStoragePath(path: string): boolean {
  return path.length > 0
    && path.length <= 2048
    && !path.startsWith('/')
    && !path.includes('\\')
    && !path.includes('//')
    && /^[A-Za-z0-9._/-]+\.pdf$/i.test(path)
    && path.split('/').every((part) => part && part !== '.' && part !== '..');
}

export function publicPdfUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${PDF_BUCKET}/${encodedPath(path)}`;
}

/** A random ASCII path avoids Bengali filename and URL encoding problems. */
export function createPdfStoragePath(date = new Date()): string {
  const id = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${date.getTime()}-${Math.random().toString(36).slice(2)}`;
  return `${date.getFullYear()}/${id}.pdf`;
}

/** Immediate, user-friendly checks; the bucket enforces these limits again. */
export function pdfFileError(file: File): string {
  if (!file.size) return 'The selected PDF is empty.';
  if (file.size > PDF_MAX_BYTES) return 'PDF files must be 32 MB or smaller.';
  const hasPdfName = /\.pdf$/i.test(file.name);
  const hasPdfMime = file.type === 'application/pdf' || (!file.type && hasPdfName);
  if (!hasPdfMime) return 'Choose a PDF file.';
  return '';
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const message = (payload as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

/**
 * Upload the binary directly to Storage, not through the 4 MB JSON API proxy.
 * The opaque dashboard session is checked by the existing Storage RLS policy.
 */
export async function uploadStudioPdf(file: File, path = createPdfStoragePath()): Promise<StudioPdfUploadResult> {
  if (!isSafePdfStoragePath(path)) throw new ApiError(400, 'The PDF storage path is not valid.', 'invalid_pdf');
  const token = studioSessionToken();
  if (!token) throw new ApiError(401, 'Sign in to the editorial dashboard to continue.', 'unauthorized');
  const immediateError = pdfFileError(file);
  if (immediateError) throw new ApiError(400, immediateError, 'invalid_pdf');

  // A filename and MIME type alone are not enough to identify a PDF.
  const signature = await file.slice(0, 1024).text();
  if (!signature.includes('%PDF-')) {
    throw new ApiError(400, 'The selected file does not contain a PDF document.', 'invalid_pdf');
  }

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/storage/v1/object/${PDF_BUCKET}/${encodedPath(path)}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        'x-dashboard-session': token,
        'x-upsert': 'false',
        'cache-control': 'max-age=3600',
        'content-type': 'application/pdf',
      },
      body: file,
      credentials: 'omit',
    });
  } catch {
    throw new ApiError(0, 'Supabase Storage could not be reached. Check your connection.', 'network');
  }

  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    // Storage sometimes wraps an RLS denial in an HTTP 400 response with a
    // nested statusCode of 403. Honor that status so the UI can explain it.
    const nestedStatus = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? Number((payload as { statusCode?: unknown }).statusCode)
      : 0;
    const status = response.status === 400 && Number.isFinite(nestedStatus) && nestedStatus >= 400
      ? nestedStatus
      : response.status;
    const fallback = status === 413
      ? 'The PDF exceeds the bucket’s 32 MB limit.'
      : `PDF upload failed (${status}).`;
    const message = errorMessage(payload, fallback);
    if (status === 401) throw new ApiError(401, 'Your Studio session has expired. Sign in again.', 'unauthorized');
    if (status === 403) throw new ApiError(403, 'Your account does not have Books upload permission.', 'forbidden');
    throw new ApiError(status, message, 'storage_error');
  }

  return {
    path,
    publicUrl: publicPdfUrl(path),
    fileSizeMb: Math.round((file.size / (1024 * 1024) + Number.EPSILON) * 100) / 100,
  };
}

/** Best-effort cleanup when Storage succeeded but the book record did not save. */
export async function discardStudioPdf(path: string): Promise<boolean> {
  const token = studioSessionToken();
  if (!token || !isSafePdfStoragePath(path)) return false;
  try {
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${PDF_BUCKET}`, {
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
