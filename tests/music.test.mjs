import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.tmp-api', 'server');
if (!fs.existsSync(path.join(out, 'router.js'))) throw new Error('Run npm run test:api first');
const { handle } = await import(new URL(`file://${path.join(out, 'router.js')}`).href);
const { readEnv } = await import(new URL(`file://${path.join(out, 'env.js')}`).href);
const { parseYouTubeUrl } = await import(new URL(`file://${path.join(root, '.tmp-api', 'shared', 'youtube.js')}`).href);

const env = readEnv({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
  SUPABASE_SERVICE_ROLE_KEY: '',
  AUTH_JWT_SECRET: '',
});
const sessionHeaders = { 'x-dashboard-session': 'retained-session-token' };
const session = {
  ok: true,
  expires_at: '2099-01-01T00:00:00Z',
  user: {
    id: 'user-1', username: 'editor', display_name: 'Editor', role: 'Editor', role_slug: 'editor',
    permissions: ['music'],
  },
};

function call(method, route, options = {}) {
  return handle({
    method, path: route, query: {}, body: options.body,
    headers: options.headers || {}, ip: `music-test-${Math.random()}`,
  }, options.env || env);
}

function stub(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const normalizedInit = { ...init, method: init.method || 'GET' };
    calls.push({ url: String(url), init: normalizedInit });
    const result = typeof reply === 'function' ? reply(String(url), normalizedInit, calls.length) : reply;
    if (result instanceof Response) return result;
    return {
      ok: true, status: 200,
      headers: { get: () => null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function track(overrides = {}) {
  return {
    id: 'track-1', title: 'Song One', bn_title: 'গান এক', artist: 'Artist One', bn_artist: 'শিল্পী এক',
    album: 'Album One', bn_album: 'অ্যালবাম এক', genre: 'ভজন', description: 'A song description',
    lyrics: 'First line\nSecond line', video_link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    thumbnail_url: 'https://images.example.test/cover.jpg', imgbb_delete_url: '', image_meta: {},
    artist_image: 'https://images.example.test/artist.jpg', artist_description: 'Artist bio',
    album_image: 'https://images.example.test/album.jpg', album_description: 'Album bio',
    audio_url: 'https://example.test/song.mp3', file_provider: 'url', file_storage_path: '',
    file_size_mb: 4.25, duration_seconds: 185, sort_order: 2, status: 'Published',
    uploader_name: '', love_count: 3, views_count: 10,
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

test('music endpoints require authentication and the music permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/music');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...session, user: { ...session.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/music', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden read must not query music_tracks');
  } finally { denied.restore(); }
});

test('music options require authentication and the music permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/music/options');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...session, user: { ...session.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/music/options', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden options read must not query option rows');
  } finally { denied.restore(); }
});

test('music options derive distinct choices and saved autofill metadata', async () => {
  const musicRows = [
    track({
      artist: 'Artist One', bn_artist: '', artist_image: '', artist_description: 'First bio',
      album: 'Album One', bn_album: '', album_image: '', album_description: '',
      genre: 'ভজন, রক', thumbnail_url: 'https://images.example.test/genre-cover.jpg',
    }),
    track({
      id: 'track-2', artist: 'artist one', bn_artist: 'শিল্পী এক',
      artist_image: 'https://images.example.test/artist.jpg', artist_description: '',
      album: 'Album One', bn_album: 'অ্যালবাম এক',
      album_image: 'https://images.example.test/album.jpg', album_description: 'Album bio',
      genre: 'রক;\nলোকগীতি',
    }),
    track({ id: 'track-3', artist: '', album: '', genre: '' }),
  ];
  const categoryRows = [
    { id: 'category-1', title: 'পল্লী', sub_title: '', thumbnail: '' },
    { id: 'category-2', title: 'ভজন', sub_title: '', thumbnail: '' },
  ];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    const offset = Number(new URL(url).searchParams.get('offset') || 0);
    if (url.includes('/rest/v1/music_tracks')) return offset === 0 ? musicRows : [];
    if (url.includes('/rest/v1/categories')) return offset === 0 ? categoryRows : [];
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/music/options', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.artists, [{
      value: 'Artist One', bnValue: 'শিল্পী এক',
      image: 'https://images.example.test/artist.jpg', description: 'First bio',
    }]);
    assert.deepEqual(response.body.albums, [{
      value: 'Album One', bnValue: 'অ্যালবাম এক',
      image: 'https://images.example.test/album.jpg', description: 'Album bio',
    }]);
    assert.deepEqual(response.body.categories.map((option) => option.value).sort(), [
      'ভজন', 'লোকগীতি', 'পল্লী', 'রক',
    ].sort());
    assert.equal(response.body.categories.find((option) => option.value === 'ভজন').image, '');
    assert.equal(response.body.categories.find((option) => option.value === 'রক').image, 'https://images.example.test/genre-cover.jpg');
    const musicRead = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/music_tracks'));
    assert.match(new URL(musicRead.url).searchParams.get('select'), /artist_image/);
    assert.match(new URL(musicRead.url).searchParams.get('select'), /album_description/);
    const categoryRead = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/categories'));
    assert.equal(new URL(categoryRead.url).searchParams.get('select'), 'id,title,sub_title,thumbnail');
  } finally { stubbed.restore(); }
});

test('music list reads every moderation status and maps the editor shape', async () => {
  const rows = [
    track(),
    track({ id: 'track-2', title: 'Pending Song', status: 'Pending', audio_url: 'https://example.test/pending.mp3' }),
  ];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks')) {
      const offset = Number(new URL(url).searchParams.get('offset') || 0);
      return offset === 0 ? rows : [];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/music', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 2);
    assert.equal(response.body.items[0].bnTitle, 'গান এক');
    assert.equal(response.body.items[0].durationSeconds, 185);
    assert.equal(response.body.items[1].status, 'Pending');
    assert.equal('imgbbDeleteUrl' in response.body.items[0], false);
    const read = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/music_tracks'));
    assert.equal(new URL(read.url).searchParams.get('status'), null);
    assert.equal(read.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('music list continues past a database page cap', async () => {
  const rows = Array.from({ length: 62 }, (_, index) => track({ id: `track-${index + 1}`, title: `Song ${index + 1}` }));
  const offsets = [];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    const offset = Number(new URL(url).searchParams.get('offset') || 0);
    offsets.push(offset);
    return rows.slice(offset, offset + 50);
  });
  try {
    const response = await call('GET', '/api/studio/music', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 62);
    assert.deepEqual(offsets, [0, 50, 62]);
  } finally { stubbed.restore(); }
});

test('URL track creation is allow-listed and defaults to Published', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...track(), ...inserted, id: 'track-new' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/music', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-id', title: '  New   Song  ', audioUrl: 'https://example.test/new.mp3',
        bnTitle: 'নতুন গান', artist: 'New Artist', fileProvider: 'url', fileStoragePath: '',
        durationSeconds: 200, sortOrder: 4, unknown: 'discard me',
      },
    });
    assert.equal(response.status, 200);
    assert.equal(inserted.title, 'New Song');
    assert.equal(inserted.audio_url, 'https://example.test/new.mp3');
    assert.equal(inserted.file_provider, 'url');
    assert.equal(inserted.file_storage_path, '');
    assert.equal(inserted.status, 'Published');
    assert.equal(inserted.duration_seconds, 200);
    assert.equal('id' in inserted, false);
    assert.equal('unknown' in inserted, false);
    assert.equal('user_id' in inserted, false);
    assert.equal(response.body.id, 'track-new');
  } finally { stubbed.restore(); }
});

test('Storage track creation derives the public audio URL from its path', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...track(), ...inserted, id: 'track-stored' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/music', {
      headers: sessionHeaders,
      body: {
        title: 'Stored Song', file_provider: 'supabase-storage',
        file_storage_path: '2026/stored song.mp3'.replace(' ', '-'),
        audio_url: 'https://attacker.invalid/ignored.mp3', file_size_mb: 1.25,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(inserted.file_provider, 'supabase-storage');
    assert.equal(inserted.file_storage_path, '2026/stored-song.mp3');
    assert.equal(inserted.audio_url, 'https://example.supabase.co/storage/v1/object/public/music/2026/stored-song.mp3');
    assert.equal(response.body.fileStoragePath, '2026/stored-song.mp3');
  } finally { stubbed.restore(); }
});

test('partial music updates preserve the existing audio and reject unknown fields', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'GET') return [track()];
    if (url.includes('/rest/v1/music_tracks') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...track(), ...patched }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/music/track-1', {
      headers: sessionHeaders,
      body: { title: 'Updated Song', status: 'Pending', unknown: 'discard me' },
    });
    assert.equal(response.status, 200);
    assert.equal(patched.title, 'Updated Song');
    assert.equal(patched.status, 'Pending');
    assert.equal(patched.audio_url, 'https://example.test/song.mp3');
    assert.equal(patched.file_provider, 'url');
    assert.equal('unknown' in patched, false);
    assert.equal(typeof patched.updated_at, 'string');
    assert.equal(response.body.title, 'Updated Song');
    const update = stubbed.calls.find((entry) => entry.init.method === 'PATCH');
    assert.equal(new URL(update.url).searchParams.get('id'), 'eq.track-1');
  } finally { stubbed.restore(); }
});

test('invalid music input is rejected before a database write', async () => {
  let writes = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && ['POST', 'PATCH'].includes(init.method)) writes += 1;
    return [];
  });
  try {
    const cases = [
      { title: ' ' },
      { title: 'Bad URL', audioUrl: 'javascript:alert(1)' },
      { title: 'Other video host', audioUrl: 'https://example.test/song.mp3', videoLink: 'https://vimeo.com/12345' },
      { title: 'Lookalike host', audioUrl: 'https://example.test/song.mp3', videoLink: 'https://youtube.com.example.test/watch?v=dQw4w9WgXcQ' },
      { title: 'Missing video id', audioUrl: 'https://example.test/song.mp3', videoLink: 'https://www.youtube.com/watch' },
      { title: 'Bad path', fileProvider: 'supabase-storage', fileStoragePath: '../secret.mp3' },
      { title: 'Missing audio' },
      { title: 'Bad status', audioUrl: 'https://example.test/song.mp3', status: 'Draft' },
      { title: 'Too large', fileProvider: 'supabase-storage', fileStoragePath: '2026/large.mp3', fileSizeMb: 33 },
    ];
    for (const body of cases) {
      const response = await call('POST', '/api/studio/music', { headers: sessionHeaders, body });
      assert.equal(response.status, 400, JSON.stringify(body));
    }
    assert.equal(writes, 0);
  } finally { stubbed.restore(); }
});

test('YouTube previews use a privacy-enhanced embed and never another host', () => {
  const video = parseYouTubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(video?.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(video?.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(parseYouTubeUrl('https://www.facebook.com/watch/?v=123456'), null);
  assert.equal(parseYouTubeUrl('https://vimeo.com/12345'), null);
});

test('music video links accept supported YouTube URLs and preserve the original', async () => {
  const inserted = [];
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'POST') {
      inserted.push(JSON.parse(init.body));
      return [{ ...track(), ...inserted.at(-1) }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  const links = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
  ];
  try {
    for (const videoLink of links) {
      const response = await call('POST', '/api/studio/music', {
        headers: sessionHeaders,
        body: { title: 'Video track', audioUrl: 'https://example.test/song.mp3', videoLink },
      });
      assert.equal(response.status, 200, `${videoLink}: ${JSON.stringify(response.body)}`);
      assert.equal(response.body.videoLink, videoLink);
    }
    assert.equal(inserted.length, links.length);
    assert.deepEqual(inserted.map((row) => row.video_link), links);
  } finally { stubbed.restore(); }
});

test('Music editors can use the existing cover image uploader', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url === 'https://api.imgbb.com/1/upload') {
      return {
        success: true,
        data: {
          url: 'https://i.ibb.co/test/song.webp', display_url: 'https://i.ibb.co/test/song.webp',
          delete_url: '', size: 123, time: 1760000000, image: { filename: 'song.webp', mime: 'image/webp' },
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: 'test-imgbb-secret' },
      body: { image: 'data:image/webp;base64,aW1hZ2U=', filename: 'song.webp' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.url, 'https://i.ibb.co/test/song.webp');
  } finally { stubbed.restore(); }
});

test('URL track deletion does not attempt Storage cleanup', async () => {
  let storageCalls = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'GET') return [track()];
    if (url.includes('/rest/v1/music_tracks') && init.method === 'DELETE') return [track()];
    if (url.includes('/storage/v1/object/music')) storageCalls += 1;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/music/track-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'track-1', storageDeleted: null });
    assert.equal(storageCalls, 0);
  } finally { stubbed.restore(); }
});

test('Storage track deletion removes the record and cleans up its audio', async () => {
  const current = track({
    file_provider: 'supabase-storage', file_storage_path: '2026/stored.mp3',
    audio_url: 'https://example.supabase.co/storage/v1/object/public/music/2026/stored.mp3',
  });
  let storageBody;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/music_tracks') && init.method === 'GET') return [current];
    if (url.includes('/rest/v1/music_tracks') && init.method === 'DELETE') return [current];
    if (url === 'https://example.supabase.co/storage/v1/object/music' && init.method === 'DELETE') {
      storageBody = JSON.parse(init.body);
      return { message: 'success' };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/music/track-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'track-1', storageDeleted: true });
    assert.deepEqual(storageBody, { prefixes: ['2026/stored.mp3'] });
    const storageCall = stubbed.calls.find((entry) => entry.url.endsWith('/storage/v1/object/music'));
    assert.equal(storageCall.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});
