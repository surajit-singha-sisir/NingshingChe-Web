import { ApiError, badRequest, unavailable } from './errors.js';
import type { Env } from './env.js';

/**
 * ImgBB is called only by the protected server route. The browser sends an
 * image, never this key, and the response is reduced to the small metadata
 * shape used by the existing blogs/submitted_blogs columns.
 */
export interface ImgbbImageMeta {
  mime: string;
  size: number;
  filename: string;
  provider: 'imgbb';
  display_url: string;
  uploaded_at: string;
}

export interface ImgbbMedia {
  url: string;
  display_url: string;
  delete_url: string;
  filename: string;
  size: number;
  mime: string;
  provider: 'imgbb';
  uploaded_at: string;
}

export interface ImgbbUploadResult extends ImgbbMedia {
  image_meta: ImgbbImageMeta;
}

interface ImgbbResponseData {
  url?: unknown;
  display_url?: unknown;
  delete_url?: unknown;
  size?: unknown;
  mime?: unknown;
  name?: unknown;
  time?: unknown;
  image?: { filename?: unknown; mime?: unknown } | null;
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// Base64 expands binary data by about 4/3; this stays below the 4 MiB JSON
// proxy limit after the data-URL prefix and article metadata are included.
const MAX_BASE64_LENGTH = 3 * 1024 * 1024;
const ACCEPTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ENDPOINT = 'https://api.imgbb.com/1/upload';

function text(value: unknown, fallback = '', max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : fallback;
}

function externalUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const parsed = new URL(value);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) return '';
    return value;
  } catch {
    return '';
  }
}

function uploadInput(body: unknown): { base64: string; mime: string; filename: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the image as an object with an image data URL.');
  }
  const input = body as Record<string, unknown>;
  const raw = input.image ?? input.data;
  if (typeof raw !== 'string' || !raw.trim()) throw badRequest('Choose an image to upload.');

  let mime = text(input.mime).toLowerCase();
  let base64 = '';
  const dataUrl = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(raw.trim());
  if (dataUrl) {
    mime = dataUrl[1].toLowerCase();
    base64 = dataUrl[2].replace(/\s/g, '');
  } else {
    // Raw base64 is accepted as well as a data URL, which is useful for API
    // clients. It still has to declare one of the three supported image types.
    if (!ACCEPTED_MIME.has(mime) || !/^[a-z0-9+/=\s]+$/i.test(raw)) {
      throw badRequest('Use a JPEG, PNG, or WebP image data URL.');
    }
    base64 = raw.replace(/\s/g, '');
  }
  mime = mime === 'image/jpg' ? 'image/jpeg' : mime;
  if (!ACCEPTED_MIME.has(mime)) throw badRequest('Use a JPEG, PNG, or WebP image.');
  if (!base64 || base64.length > MAX_BASE64_LENGTH || base64.length % 4 === 1) {
    throw badRequest('The image data is invalid or too large.');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    throw badRequest('The image must be no larger than 2 MB after compression.');
  }
  const filename = text(input.filename || input.name || input.originalName, 'image.webp', 180)
    .replace(/[\\/]/g, '_')
    .replace(/[\r\n]/g, ' ')
    || 'image.webp';
  return { base64, mime, filename };
}

function uploadedAt(value: unknown): string {
  const seconds = typeof value === 'number' ? value : Number(value);
  if (Number.isFinite(seconds) && seconds > 0) {
    const date = new Date(seconds * 1000);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date().toISOString();
}

/** Upload one already-compressed image and return safe, database-ready media. */
export async function uploadImgbbImage(env: Env, body: unknown): Promise<ImgbbUploadResult> {
  if (!env.imgbbApiKey) {
    throw unavailable('Image uploads are not configured. Set IMGBB_API_KEY in the hosting environment.', {
      missing: ['IMGBB_API_KEY'],
    });
  }
  const input = uploadInput(body);
  const form = new FormData();
  // Keep the credential in the request body, not in a URL or a log message.
  form.append('key', env.imgbbApiKey);
  form.append('image', input.base64);
  form.append('name', input.filename.replace(/\.[^.]+$/, '').slice(0, 100));

  let response: Response;
  try {
    response = await fetch(ENDPOINT, { method: 'POST', body: form });
  } catch {
    throw new ApiError(502, 'imgbb_unavailable', 'ImgBB could not be reached. Please try again.');
  }

  let payload: { success?: unknown; data?: ImgbbResponseData | null } | null = null;
  try {
    payload = await response.json() as { success?: unknown; data?: ImgbbResponseData | null };
  } catch {
    throw new ApiError(502, 'imgbb_error', 'ImgBB returned an invalid response. Please try again.');
  }
  if (!response.ok || payload?.success === false || !payload.data) {
    // Do not forward provider error bodies: they can contain request details.
    throw new ApiError(502, 'imgbb_error', 'ImgBB could not upload this image. Please try again.');
  }

  const data = payload.data;
  const url = externalUrl(data.url) || externalUrl(data.display_url);
  if (!url) throw new ApiError(502, 'imgbb_error', 'ImgBB did not return a usable image URL.');
  const displayUrl = externalUrl(data.display_url) || url;
  const deleteUrl = externalUrl(data.delete_url);
  const filename = text(data.image?.filename || data.name, input.filename, 180) || input.filename;
  const size = Number(data.size);
  const mime = text(data.image?.mime || data.mime, input.mime, 100) || input.mime;
  const media: ImgbbMedia = {
    url,
    display_url: displayUrl,
    delete_url: deleteUrl,
    filename,
    size: Number.isFinite(size) && size >= 0 ? size : Buffer.byteLength(input.base64, 'base64'),
    mime,
    provider: 'imgbb',
    uploaded_at: uploadedAt(data.time),
  };
  const imageMeta: ImgbbImageMeta = {
    mime: media.mime,
    size: media.size,
    filename: media.filename,
    provider: 'imgbb',
    display_url: media.display_url,
    uploaded_at: media.uploaded_at,
  };
  return { ...media, image_meta: imageMeta };
}
