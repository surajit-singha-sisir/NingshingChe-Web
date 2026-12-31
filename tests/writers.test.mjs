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
    permissions: ['authors', 'blogs'],
  },
};

function call(method, route, options = {}) {
  return handle({
    method,
    path: route,
    query: {},
    body: options.body,
    headers: options.headers || {},
    ip: `writer-test-${Math.random()}`,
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
      ok: true,
      status: 200,
      headers: { get: (name) => name.toLowerCase() === 'content-range' ? '0-0/1' : null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function writer(overrides = {}) {
  return {
    id: 'writer-1',
    title: 'Writer One',
    image: 'https://images.example.test/writer.jpg',
    designation: 'Editor',
    description: 'A writer biography',
    is_verified: true,
    location: 'Dhaka',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function databaseError(status, code, message) {
  return new Response(JSON.stringify({ code, message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('writer endpoints require authentication and the authors permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/writers');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...session, user: { ...session.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/writers', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden read must not query authors');
  } finally { denied.restore(); }
});

test('writer list fetches fresh profile data from the Supabase authors table', async () => {
  let rows = [writer()];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/authors')) return rows;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const first = await call('GET', '/api/studio/writers', { headers: sessionHeaders });
    assert.equal(first.status, 200);
    assert.equal(first.body.total, 1);
    assert.equal(first.body.items[0].name, 'Writer One');
    assert.equal(first.body.items[0].designation, 'Editor');
    assert.equal(first.body.items[0].verified, true);
    assert.equal(first.body.items[0].location, 'Dhaka');

    rows = [writer({ title: 'Updated Writer', designation: 'Researcher' })];
    const second = await call('GET', '/api/studio/writers', { headers: sessionHeaders });
    assert.equal(second.body.items[0].name, 'Updated Writer');
    assert.equal(second.body.items[0].designation, 'Researcher');
    const authorRead = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/authors'));
    assert.equal(authorRead.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('writer creation allows only profile fields and preserves safe defaults', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/authors') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...writer(), ...inserted, id: 'writer-new' }];
    }
    if (url.includes('/rest/v1/authors') && init.method === 'GET') {
      return [{ ...writer(), ...inserted, id: 'writer-new' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/writers', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-id', title: '  New   Writer  ', image: 'https://images.example.test/new.jpg',
        designation: 'Author', description: 'Biography', location: 'Dhaka', isVerified: true,
        imgbb_delete_url: 'attacker-url', image_meta: { attacker: true }, created_at: 'attacker-date',
      },
    });
    assert.equal(response.status, 200);
    assert.equal(inserted.title, 'New Writer');
    assert.equal(inserted.is_verified, true);
    assert.equal(inserted.imgbb_delete_url, '');
    assert.deepEqual(inserted.image_meta, {});
    assert.equal('id' in inserted, false);
    assert.equal('created_at' in inserted, false);
    assert.equal(response.body.name, 'New Writer');
  } finally { stubbed.restore(); }
});

test('writer updates are allow-listed and return the fresh profile', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/authors') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...writer(), ...patched }];
    }
    if (url.includes('/rest/v1/authors') && init.method === 'GET') {
      return [{ ...writer(), ...patched }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/writers/writer-1', {
      headers: sessionHeaders,
      body: { title: 'Updated Writer', isVerified: false, imgbb_delete_url: 'attacker', unknown: 'discard' },
    });
    assert.equal(response.status, 200);
    assert.equal(patched.title, 'Updated Writer');
    assert.equal(patched.is_verified, false);
    assert.equal(typeof patched.updated_at, 'string');
    assert.equal('imgbb_delete_url' in patched, false);
    assert.equal('unknown' in patched, false);
    assert.equal(response.body.name, 'Updated Writer');
    assert.equal(response.body.verified, false);
  } finally { stubbed.restore(); }
});

test('a writer with linked articles cannot be deleted', async () => {
  let deletes = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/blogs')) return [{ id: 'article-1' }];
    if (url.includes('/rest/v1/authors') && init.method === 'DELETE') deletes += 1;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/writers/writer-1', { headers: sessionHeaders });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'writer_in_use');
    assert.equal(deletes, 0);
  } finally { stubbed.restore(); }
});

test('an unlinked writer can be deleted', async () => {
  let deleted = false;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/blogs')) return [];
    if (url.includes('/rest/v1/authors') && init.method === 'DELETE') {
      deleted = true;
      return [{ id: 'writer-1' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/writers/writer-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'writer-1' });
    assert.equal(deleted, true);
  } finally { stubbed.restore(); }
});

test('a database foreign-key failure is reported as a linked-writer error', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/blogs')) return [];
    if (url.includes('/rest/v1/authors') && init.method === 'DELETE') {
      return databaseError(409, '23503', 'violates foreign key constraint');
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/writers/writer-1', { headers: sessionHeaders });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'writer_in_use');
  } finally { stubbed.restore(); }
});

test('invalid writer input is rejected before a database write', async () => {
  let writes = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/authors') && ['POST', 'PATCH'].includes(init.method)) writes += 1;
    return [];
  });
  try {
    const missingName = await call('POST', '/api/studio/writers', { headers: sessionHeaders, body: { title: ' ' } });
    assert.equal(missingName.status, 400);
    const badImage = await call('POST', '/api/studio/writers', {
      headers: sessionHeaders, body: { title: 'Writer', image: 'javascript:alert(1)' },
    });
    assert.equal(badImage.status, 400);
    assert.equal(writes, 0);
  } finally { stubbed.restore(); }
});

test('authors can upload a writer profile image without blogs permission', async () => {
  const authorSession = { ...session, user: { ...session.user, permissions: ['authors'] } };
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return authorSession;
    if (url === 'https://api.imgbb.com/1/upload') {
      assert.equal(init.method, 'POST');
      return {
        success: true,
        data: {
          url: 'https://i.ibb.co/test/writer.webp',
          display_url: 'https://i.ibb.co/test/writer.webp',
          delete_url: '',
          size: 123,
          time: 1760000000,
          image: { filename: 'writer.webp', mime: 'image/webp' },
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/writers/upload', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: 'test-imgbb-secret' },
      body: { image: 'data:image/webp;base64,aW1hZ2U=', filename: 'writer.webp' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.url, 'https://i.ibb.co/test/writer.webp');
    assert.equal(response.body.image_meta.filename, 'writer.webp');
  } finally { stubbed.restore(); }
});
