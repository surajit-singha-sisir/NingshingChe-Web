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

const env = readEnv({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
  SUPABASE_SERVICE_ROLE_KEY: '',
  AUTH_JWT_SECRET: '',
});
const sessionHeaders = { 'x-dashboard-session': 'retained-session-token' };
const articleRow = {
  id: 'article-1', title: 'Draft title', sub_title: '', image: 'https://images.example.test/a.jpg',
  content: '<p>Body</p>', category_title: 'News', category_slug: 'news', author_name: 'Editor',
  author_image: '', tags: [], slug: 'draft-title', is_slider: false, is_feature: false,
  is_special_article: false, views_count: 0, reading_time_minutes: 2,
  published_date: '2026-12-01', created_at: '2026-12-01T00:00:00Z', seo_description: '', status: 'Draft',
};

function call(method, route, options = {}) {
  return handle({
    method, path: route, query: {}, body: options.body,
    headers: options.headers || {}, ip: `test-${Math.random()}`,
  }, env);
}

function stub(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const result = typeof reply === 'function' ? reply(String(url), init, calls.length) : reply;
    return {
      ok: true, status: 200, headers: { get: () => null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const validSession = {
  ok: true, expires_at: '2099-01-01T00:00:00Z',
  user: { id: 'user-1', username: 'editor', role: 'Editor', permissions: ['blogs'] },
};

test('studio article reads require a retained session', async () => {
  const response = await call('GET', '/api/studio/articles');
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'unauthorized');
});

test('studio article reads revalidate the session and include drafts without a public status filter', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    const { content: _content, ...listRow } = articleRow;
    const offset = Number(new URL(url).searchParams.get('offset') || 0);
    return offset === 0 ? [listRow] : [];
  });
  try {
    const response = await call('GET', '/api/studio/articles', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 1);
    assert.equal(response.body.items[0].status, 'Draft');
    assert.equal(response.body.items[0].content, '', 'list responses do not include article bodies');
    const blogRead = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/blogs'));
    const url = new URL(blogRead.url);
    assert.equal(url.searchParams.get('status'), null);
    assert.ok(!url.searchParams.get('select').split(',').includes('content'));
    assert.equal(blogRead.init.headers['x-dashboard-session'], 'retained-session-token');
    assert.equal(blogRead.init.headers.apikey, 'publishable-test-key');
    assert.ok(!JSON.stringify(response.body).includes('publishable-test-key'));
  } finally { stubbed.restore(); }
});

test('a draft keeps an empty publication date while its URL retains the date fallback', async () => {
  const draft = { ...articleRow, published_date: null, status: 'Draft' };
  const stubbed = stub((url) => url.includes('/rpc/dashboard_session') ? validSession : [draft]);
  try {
    const response = await call('GET', '/api/studio/articles/article-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.publishedDate, '');
    assert.equal(response.body.path, '/2026/12/draft-title.kehem');
  } finally { stubbed.restore(); }
});

test('staff reads continue past a database page cap instead of returning only 50 rows', async () => {
  const { content: _content, ...listRow } = articleRow;
  const allRows = Array.from({ length: 62 }, (_, index) => ({
    ...listRow,
    id: `article-${index + 1}`,
    title: `Article ${index + 1}`,
    status: index % 2 ? 'Draft' : 'Publish',
  }));
  const offsets = [];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    const offset = Number(new URL(url).searchParams.get('offset') || 0);
    offsets.push(offset);
    // Simulate a server that ignores the requested limit and returns at most
    // 50 rows, without a content-range total header.
    return allRows.slice(offset, offset + 50);
  });
  try {
    const response = await call('GET', '/api/studio/articles', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 62);
    assert.equal(response.body.items.filter((item) => item.status === 'Draft').length, 31);
    assert.deepEqual(offsets, [0, 50, 62]);
  } finally { stubbed.restore(); }
});

test('studio writes reject users without the blogs permission', async () => {
  const stubbed = stub({ ...validSession, user: { ...validSession.user, permissions: [] } });
  try {
    const response = await call('PATCH', '/api/studio/articles/article-1', {
      headers: sessionHeaders, body: { title: 'Changed' },
    });
    assert.equal(response.status, 403);
    assert.equal(stubbed.calls.length, 1, 'no article write should reach the database');
  } finally { stubbed.restore(); }
});

test('updates use an allow-listed payload and require an affected row', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    if (init.method === 'PATCH') return [{ ...articleRow, title: 'Changed' }];
    return [{ ...articleRow, title: 'Changed' }];
  });
  try {
    const response = await call('PATCH', '/api/studio/articles/article-1', {
      headers: sessionHeaders,
      body: { title: 'Changed', id: 'attacker-controlled', unknown: 'discard me' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.title, 'Changed');
    const patch = stubbed.calls.find((entry) => entry.init.method === 'PATCH');
    assert.deepEqual(JSON.parse(patch.init.body), { title: 'Changed' });
    assert.equal(new URL(patch.url).searchParams.get('id'), 'eq.article-1');
  } finally { stubbed.restore(); }
});

test('deletion requires a confirmed route and reports missing affected rows', async () => {
  const stubbed = stub((url) => url.includes('/rpc/dashboard_session') ? validSession : []);
  try {
    const response = await call('DELETE', '/api/studio/articles/article-1', { headers: sessionHeaders });
    assert.equal(response.status, 404);
    const remove = stubbed.calls.find((entry) => entry.init.method === 'DELETE');
    assert.ok(remove, 'the DELETE method must reach the article service');
    assert.equal(new URL(remove.url).searchParams.get('id'), 'eq.article-1');
  } finally { stubbed.restore(); }
});

test('deletion succeeds only after the database confirms an affected row', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    assert.equal(init.method, 'DELETE');
    return [{ id: 'article-1' }];
  });
  try {
    const response = await call('DELETE', '/api/studio/articles/article-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'article-1' });
    const remove = stubbed.calls.find((entry) => entry.init.method === 'DELETE');
    assert.equal(remove.init.headers.Prefer, 'return=representation');
  } finally { stubbed.restore(); }
});

test('the removed admin API remains unavailable', async () => {
  for (const route of ['/api/admin/rows', '/api/admin/schema', '/api/admin/audit']) {
    const response = await call('GET', route);
    assert.equal(response.status, 404);
  }
});
