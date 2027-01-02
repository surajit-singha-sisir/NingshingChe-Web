import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const sessionValues = new Map();
const storage = {
  getItem: (key) => sessionValues.get(key) || null,
  setItem: (key, value) => sessionValues.set(key, String(value)),
  removeItem: (key) => sessionValues.delete(key),
};
let server;
let music;
let catbox;

before(async () => {
  sessionValues.set('nc:admin-session', JSON.stringify({
    version: 2,
    mode: 'supabase-rbac',
    token: 'test-session-token',
    expiresAt: Date.now() + 60_000,
  }));
  globalThis.window = { sessionStorage: storage, localStorage: storage };
  server = await createServer({
    configFile: false,
    root,
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom',
  });
  music = await server.ssrLoadModule('/src/vue/studio-music.ts');
  catbox = await server.ssrLoadModule('/src/vue/catbox.ts');
});

after(async () => {
  await server?.close();
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

function audioFile() {
  return new File([new Uint8Array([1, 2, 3, 4])], 'song.mp3', { type: 'audio/mpeg' });
}

function mockFetch(t, reply) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    const result = typeof reply === 'function' ? await reply(call, calls.length) : reply;
    if (result instanceof Error) throw result;
    return result;
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  return calls;
}

function response(body, status = 200) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': typeof body === 'string' ? 'text/plain' : 'application/json' },
  });
}

test('Catbox receives the audio as a direct multipart upload and returns its URL', async (t) => {
  const calls = mockFetch(t, () => response('https://files.catbox.moe/abc123.mp3\n'));
  const file = audioFile();
  const result = await catbox.uploadCatboxAudio(file);

  assert.equal(result, 'https://files.catbox.moe/abc123.mp3');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://catbox.moe/user/api.php');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.ok(calls[0].init.body instanceof FormData);
  assert.equal(calls[0].init.body.get('reqtype'), 'fileupload');
  const uploaded = calls[0].init.body.get('fileToUpload');
  assert.equal(uploaded.name, 'song.mp3');
  assert.equal(uploaded.type, 'audio/mpeg');
  assert.equal(calls[0].init.headers, undefined, 'no custom header should trigger a CORS preflight');
});

test('Catbox rejects malformed responses and request failures for the fallback', async (t) => {
  for (const reply of [
    () => response('Error: Invalid uploader', 412),
    () => response('Error: not a file URL'),
    () => response('https://example.test/not-catbox.mp3'),
    () => new Error('network unavailable'),
  ]) {
    mockFetch(t, reply);
    assert.equal(await catbox.uploadCatboxAudio(audioFile()), null);
  }
});

test('uploaded music tries Catbox first and does not call Supabase after success', async (t) => {
  const calls = mockFetch(t, () => response('https://files.catbox.moe/abc123.mp3'));
  const result = await music.uploadStudioAudio(audioFile(), '2026/test-song.mp3');

  assert.deepEqual(result, {
    path: '',
    publicUrl: 'https://files.catbox.moe/abc123.mp3',
    fileProvider: 'url',
    fileSizeMb: 0,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://catbox.moe/user/api.php');
});

test('uploaded music falls back to authenticated Supabase Storage when Catbox fails', async (t) => {
  const calls = mockFetch(t, (call) => {
    if (call.url === 'https://catbox.moe/user/api.php') return response('Error: unavailable', 503);
    if (call.url.includes('supabase.co/storage/v1/object/music/2026/test-song.mp3')) {
      return response({ Key: '2026/test-song.mp3' });
    }
    throw new Error(`Unexpected request: ${call.url}`);
  });
  const result = await music.uploadStudioAudio(audioFile(), '2026/test-song.mp3');

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://catbox.moe/user/api.php');
  assert.match(calls[1].url, /supabase\.co\/storage\/v1\/object\/music\/2026\/test-song\.mp3$/);
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(calls[1].init.headers['x-dashboard-session'], 'test-session-token');
  assert.equal(result.path, '2026/test-song.mp3');
  assert.equal(result.fileProvider, 'supabase-storage');
  assert.equal(result.publicUrl, music.publicMusicUrl('2026/test-song.mp3'));
});
