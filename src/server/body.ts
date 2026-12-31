import { ApiError } from './errors.js';

/**
 * The browser uploader targets 2 MiB of binary data (about 2.8 MiB base64).
 * Keep the JSON proxy below the hosting request limit while leaving room for
 * article fields and metadata around that payload.
 */
export const MAX_JSON_BODY_BYTES = 4 * 1024 * 1024;

/** Read a JSON request body once, with the same limit in Vercel and Vite. */
export async function readJsonBody(
  req: AsyncIterable<Buffer | Uint8Array | string> & { body?: unknown },
): Promise<unknown> {
  if (req.body !== undefined) {
    const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (serialized && Buffer.byteLength(serialized) > MAX_JSON_BODY_BYTES) {
      throw new ApiError(413, 'payload_too_large', 'The request body is too large.');
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_JSON_BODY_BYTES) {
      throw new ApiError(413, 'payload_too_large', 'The request body is too large.');
    }
    chunks.push(buffer);
  }
  if (!chunks.length) return undefined;
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
