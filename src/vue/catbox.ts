const CATBOX_API_URL = 'https://catbox.moe/user/api.php';
const CATBOX_TIMEOUT_MS = 120_000;

function catboxUrl(value: string): string | null {
  const clean = value.trim();
  try {
    const url = new URL(clean);
    if (
      url.protocol === 'https:'
      && url.hostname === 'files.catbox.moe'
      && !url.username
      && !url.password
      && url.pathname.length > 1
    ) return clean;
  } catch {
    // Catbox returns plain text; anything other than its direct URL is a failure.
  }
  return null;
}

/**
 * Upload directly from the browser so large audio files never cross our API
 * proxy. A failed or malformed Catbox response returns null for the caller's
 * Supabase Storage fallback.
 */
export async function uploadCatboxAudio(
  file: File,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const form = new FormData();
  form.append('reqtype', 'fileupload');
  form.append('fileToUpload', file, file.name);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CATBOX_TIMEOUT_MS);
  try {
    const response = await fetchImpl(CATBOX_API_URL, {
      method: 'POST',
      body: form,
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return catboxUrl(await response.text());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
