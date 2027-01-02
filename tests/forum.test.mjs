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
const session = {
  ok: true,
  expires_at: '2099-01-01T00:00:00Z',
  user: {
    id: 'user-1', username: 'editor', display_name: 'Editor', role: 'Editor', role_slug: 'editor',
    permissions: ['forum'],
  },
};
const categoryRow = {
  id: 'category-1', slug: 'general', title: 'General discussion', description: 'General topics',
  position: 1, is_locked: false, created_at: '2026-01-01T00:00:00Z',
};
const discussionRow = {
  id: 'discussion-1', category_id: 'category-1', title: 'Welcome to the Forum',
  body: '<p>Welcome readers</p>', status: 'Draft', views_count: 4, replies_count: 1,
  last_reply_at: '2026-01-03T00:00:00Z', created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z', cover_image_url: 'https://images.example.test/old.jpg',
  cover_delete_url: 'https://imgbb.example.test/delete-old', is_official: false, author_name: 'Reader',
};
const replyRow = {
  id: 'reply-1', discussion_id: 'discussion-1', parent_id: null, author_name: 'Reader',
  body: 'A reader reply', status: 'Publish', is_official: false,
  created_at: '2026-01-03T00:00:00Z', edited_at: null,
};

function call(method, route, options = {}) {
  return handle({
    method, path: route, query: {}, body: options.body,
    headers: options.headers || {}, ip: `forum-test-${Math.random()}`,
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
      ok: true, status: 200, headers: { get: () => null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function page(url, rows) {
  const offset = Number(new URL(url).searchParams.get('offset') || 0);
  return offset === 0 ? rows : [];
}

function forumSession(overrides = {}) {
  return { ...session, user: { ...session.user, ...overrides } };
}

test('Forum endpoints require authentication and the forum permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/forum');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub(forumSession({ permissions: ['blogs'] }));
  try {
    const response = await call('POST', '/api/studio/forum/discussions', {
      headers: sessionHeaders,
      body: { categoryId: 'category-1', title: 'Valid title', body: 'Valid body' },
    });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden write must not reach the database');
  } finally { denied.restore(); }
});

test('Forum list includes private moderation states but omits bodies and reader reaction identifiers', async () => {
  const hidden = { ...discussionRow, id: 'discussion-2', status: 'Unpublish', title: 'Hidden thread' };
  const removed = { ...replyRow, id: 'reply-2', status: 'Removed', body: 'Removed reply' };
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_categories')) return page(url, [categoryRow]);
    if (url.includes('/rest/v1/forum_discussions')) return page(url, [discussionRow, hidden]);
    if (url.includes('/rest/v1/forum_replies')) return page(url, [replyRow, removed]);
    if (url.includes('/rest/v1/forum_reactions')) return page(url, [
      { reply_id: 'reply-1', kind: 'like' },
      { reply_id: 'reply-1', kind: 'like' },
      { reply_id: 'reply-1', kind: 'agree' },
      { reply_id: 'reply-2', kind: 'dislike', reactor_key: 'private-key', user_id: 'private-user' },
    ]);
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/forum', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.categories[0].discussionCount, 2);
    assert.equal(response.body.discussions.length, 2);
    assert.equal(response.body.discussions[0].status, 'Draft');
    assert.equal(response.body.discussions[1].status, 'Unpublish');
    assert.equal('body' in response.body.discussions[0], false);
    assert.equal(response.body.replies[0].likeCount, 2);
    assert.equal(response.body.replies[0].agreeCount, 1);
    assert.equal(response.body.replies[1].status, 'Removed');
    assert.equal(response.body.totals.reactions, 4);
    assert.equal(JSON.stringify(response.body).includes('private-key'), false);
    assert.equal(JSON.stringify(response.body).includes('private-user'), false);
    const reads = stubbed.calls.filter((entry) => entry.url.includes('/rest/v1/forum_'));
    assert.ok(reads.length >= 4);
    for (const read of reads) assert.equal(read.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('Forum staff lists continue past a database page cap', async () => {
  const rows = Array.from({ length: 62 }, (_, index) => ({
    ...discussionRow, id: `discussion-${index + 1}`, title: `Discussion ${index + 1}`,
  }));
  const offsets = [];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_discussions')) {
      const offset = Number(new URL(url).searchParams.get('offset') || 0);
      offsets.push(offset);
      return rows.slice(offset, offset + 50);
    }
    if (url.includes('/rest/v1/forum_')) return [];
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/forum', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.discussions.length, 62);
    assert.deepEqual(offsets, [0, 50, 62]);
  } finally { stubbed.restore(); }
});

test('discussion creation allow-lists fields and honors an explicit unofficial choice', async () => {
  let inserted;
  let corrected;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_categories')) return [categoryRow];
    if (url.includes('/rest/v1/forum_discussions') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...discussionRow, id: 'discussion-new', is_official: true }];
    }
    if (url.includes('/rest/v1/forum_discussions') && init.method === 'PATCH') {
      corrected = JSON.parse(init.body);
      return [{ ...discussionRow, id: 'discussion-new', is_official: false, status: 'Publish' }];
    }
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('POST', '/api/studio/forum/discussions', {
      headers: sessionHeaders,
      body: {
        categoryId: 'category-1', title: 'A valid discussion', body: '<p>Hello</p>', official: false,
        coverImageUrl: 'https://images.example.test/new.jpg', coverDeleteUrl: 'https://imgbb.example.test/delete-new',
        user_id: 'attacker', views_count: 999,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.official, false);
    assert.equal(inserted.category_id, 'category-1');
    assert.equal(inserted.is_official, false);
    assert.equal(inserted.status, 'Draft');
    assert.equal('user_id' in inserted, false);
    assert.equal('views_count' in inserted, false);
    assert.deepEqual(corrected, { is_official: false, status: 'Publish' });
  } finally { stubbed.restore(); }
});

test('discussion updates preserve ownership and clear a replaced cover delete URL', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_discussions') && init.method === 'GET') return [discussionRow];
    if (url.includes('/rest/v1/forum_categories')) return [categoryRow];
    if (url.includes('/rest/v1/forum_discussions') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...discussionRow, ...patched, status: 'Unpublish', cover_image_url: patched.cover_image_url, cover_delete_url: patched.cover_delete_url }];
    }
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/forum/discussions/discussion-1', {
      headers: sessionHeaders,
      body: { status: 'Unpublish', coverImageUrl: 'https://images.example.test/new.jpg', user_id: 'attacker', views_count: 999 },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'Unpublish');
    assert.equal(patched.status, 'Unpublish');
    assert.equal(patched.category_id, 'category-1');
    assert.equal(patched.cover_delete_url, '');
    assert.equal('user_id' in patched, false);
    assert.equal('views_count' in patched, false);
  } finally { stubbed.restore(); }
});

test('reply creation validates the thread and keeps public one-level indentation', async () => {
  let inserted;
  const parent = { ...replyRow, id: 'reply-child', parent_id: 'reply-root' };
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_discussions')) return [discussionRow];
    if (url.includes('/rest/v1/forum_replies') && init.method === 'GET') return [parent];
    if (url.includes('/rest/v1/forum_replies') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...replyRow, id: 'reply-new', ...inserted }];
    }
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('POST', '/api/studio/forum/replies', {
      headers: sessionHeaders,
      body: { discussionId: 'discussion-1', parentId: 'reply-child', body: 'A staff reply', official: true, user_id: 'attacker' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.discussionTitle, 'Welcome to the Forum');
    assert.equal(inserted.parent_id, 'reply-root');
    assert.equal(inserted.is_official, true);
    assert.equal(inserted.author_name, 'Editor');
    assert.equal('user_id' in inserted, false);
  } finally { stubbed.restore(); }
});

test('reply updates refuse to move threads or parents', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_replies')) return [replyRow];
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/forum/replies/reply-1', {
      headers: sessionHeaders, body: { discussionId: 'discussion-2' },
    });
    assert.equal(response.status, 400);
    assert.equal(stubbed.calls.some((entry) => entry.init.method === 'PATCH'), false);
  } finally { stubbed.restore(); }
});

test('reply updates allow moderation without changing thread ownership', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_replies') && init.method === 'GET') return [replyRow];
    if (url.includes('/rest/v1/forum_replies') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...replyRow, ...patched }];
    }
    if (url.includes('/rest/v1/forum_discussions')) return [discussionRow];
    if (url.includes('/rest/v1/forum_reactions')) return [];
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/forum/replies/reply-1', {
      headers: sessionHeaders, body: { body: 'Moderated reply', status: 'Unpublish' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'Unpublish');
    assert.equal(patched.discussion_id, 'discussion-1');
    assert.equal(patched.parent_id, null);
    assert.equal(patched.body, 'Moderated reply');
  } finally { stubbed.restore(); }
});

test('reaction moderation returns only a count and deletes by reply ID', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_replies') && init.method === 'GET') return [replyRow];
    if (url.includes('/rest/v1/forum_reactions') && init.method === 'DELETE') {
      return [{ reply_id: 'reply-1', reactor_key: 'private-key', user_id: 'private-user', kind: 'like' }];
    }
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/forum/replies/reply-1/reactions', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, replyId: 'reply-1', deleted: 1 });
    assert.equal(JSON.stringify(response.body).includes('private'), false);
    const removal = stubbed.calls.find((entry) => entry.init.method === 'DELETE');
    assert.equal(new URL(removal.url).searchParams.get('reply_id'), 'eq.reply-1');
  } finally { stubbed.restore(); }
});

test('category creation normalizes slugs and category deletion requires an affected row', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_categories') && init.method === 'GET') return [];
    if (url.includes('/rest/v1/forum_categories') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...categoryRow, ...inserted, id: 'category-new' }];
    }
    if (url.includes('/rest/v1/forum_categories') && init.method === 'DELETE') return [];
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const created = await call('POST', '/api/studio/forum/categories', {
      headers: sessionHeaders,
      body: { title: 'Language & Literature', description: 'Language topics', position: 2, locked: true, unknown: 'discard' },
    });
    assert.equal(created.status, 200);
    assert.equal(created.body.slug, 'language-literature');
    assert.equal(inserted.is_locked, true);
    assert.equal('unknown' in inserted, false);
    const removed = await call('DELETE', '/api/studio/forum/categories/category-new', { headers: sessionHeaders });
    assert.equal(removed.status, 404);
  } finally { stubbed.restore(); }
});

test('Forum input validation rejects short titles before any write', async () => {
  const stubbed = stub(session);
  try {
    const response = await call('POST', '/api/studio/forum/discussions', {
      headers: sessionHeaders, body: { categoryId: 'category-1', title: 'x', body: 'Valid body' },
    });
    assert.equal(response.status, 400);
    assert.equal(stubbed.calls.some((entry) => entry.url.includes('/rest/v1/forum_') && ['POST', 'PATCH', 'DELETE'].includes(entry.init.method)), false);
  } finally { stubbed.restore(); }
});

test('discussion and reply deletion use their protected record routes', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (init.method === 'DELETE' && url.includes('/rest/v1/forum_discussions')) return [{ id: 'discussion-1' }];
    if (init.method === 'DELETE' && url.includes('/rest/v1/forum_replies')) return [{ id: 'reply-1' }];
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const discussion = await call('DELETE', '/api/studio/forum/discussions/discussion-1', { headers: sessionHeaders });
    const reply = await call('DELETE', '/api/studio/forum/replies/reply-1', { headers: sessionHeaders });
    assert.equal(discussion.status, 200);
    assert.deepEqual(discussion.body, { ok: true, id: 'discussion-1' });
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.body, { ok: true, id: 'reply-1' });
    const removals = stubbed.calls.filter((entry) => entry.init.method === 'DELETE');
    assert.equal(new URL(removals[0].url).searchParams.get('id'), 'eq.discussion-1');
    assert.equal(new URL(removals[1].url).searchParams.get('id'), 'eq.reply-1');
  } finally { stubbed.restore(); }
});

test('category updates allow editorial fields without attacker-controlled columns', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/forum_categories') && init.method === 'GET') return [categoryRow];
    if (url.includes('/rest/v1/forum_categories') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...categoryRow, ...patched }];
    }
    throw new Error(`Unexpected request: ${url} ${init.method}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/forum/categories/category-1', {
      headers: sessionHeaders,
      body: { title: 'Updated category', description: 'Updated description', position: 4, locked: true, id: 'attacker' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.title, 'Updated category');
    assert.equal(patched.title, 'Updated category');
    assert.equal(patched.position, 4);
    assert.equal(patched.is_locked, true);
    assert.equal('id' in patched, false);
  } finally { stubbed.restore(); }
});
