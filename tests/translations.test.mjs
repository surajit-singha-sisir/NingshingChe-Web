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
  user: { id: 'user-1', username: 'editor', role: 'Editor', permissions: ['settings'] },
};

function call(method, route, options = {}) {
  return handle({
    method,
    path: route,
    query: {},
    body: options.body,
    headers: options.headers || {},
    ip: `translation-test-${Math.random()}`,
  }, env);
}

function stub(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const result = typeof reply === 'function' ? reply(String(url), init, calls.length) : reply;
    if (result instanceof Response) return result;
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function fixture() {
  return [
    { lang: 'bpy', label: 'Bishnupriya Manipuri', csv: 'key,value\nGreeting,নমস্কাৰ\n', row_count: 1, updated_at: '2026-01-01T00:00:00Z' },
    { lang: 'bn', label: 'Bangla', csv: 'key,value\nGreeting,Hello   world\n', row_count: 1, updated_at: '2026-01-01T00:00:00Z' },
    { lang: 'en', label: 'English', csv: 'key,value\nGreeting,Hello\n', row_count: 1, updated_at: '2026-01-01T00:00:00Z' },
  ];
}

test('translation endpoints require authentication and the settings permission', async () => {
  const anonymous = stub({});
  try {
    for (const [method, route, body] of [
      ['GET', '/api/studio/translations'],
      ['GET', '/api/studio/translations/export'],
      ['POST', '/api/studio/translations/import', { csv: '' }],
      ['PATCH', '/api/studio/translations/bpy', { rows: [] }],
    ]) {
      const response = await call(method, route, { body });
      assert.equal(response.status, 401, `${method} ${route}`);
    }
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...session, user: { ...session.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/translations', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1);
  } finally { denied.restore(); }
});

test('translation export reads the latest database CSV on every request', async () => {
  let files = fixture();
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/app_language_files')) return files;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const first = await call('GET', '/api/studio/translations/export', { headers: sessionHeaders });
    assert.equal(first.status, 200);
    assert.ok(first.body.csv.startsWith('#,bpy,bn,en,key\n'));
    assert.ok(first.body.csv.includes('নমস্কাৰ'));
    files = fixture();
    files[0].csv = 'key,value\nGreeting,নতুন সর্বশেষ\n';
    const second = await call('GET', '/api/studio/translations/export', { headers: sessionHeaders });
    assert.ok(second.body.csv.includes('নতুন সর্বশেষ'));
    assert.ok(!second.body.csv.includes('নমস্কাৰ'));
    assert.equal(stubbed.calls.filter((entry) => entry.url.includes('/rest/v1/app_language_files')).length, 2);
  } finally { stubbed.restore(); }
});

test('a valid CSV import ignores space-only read-only differences and patches only bpy', async () => {
  const files = fixture();
  let patch = null;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/app_language_files') && init.method === 'PATCH') {
      patch = { url, body: JSON.parse(init.body) };
      return [{ ...files[0], ...patch.body }];
    }
    if (url.includes('/rest/v1/app_language_files')) return files;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/translations/import', {
      headers: sessionHeaders,
      body: { csv: '#,bpy,bn,en,key\n1,নতুন,Hello world,Hello,Greeting\n' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.changed, true);
    assert.ok(patch);
    assert.equal(new URL(patch.url).searchParams.get('lang'), 'eq.bpy');
    assert.deepEqual(Object.keys(patch.body).sort(), ['csv', 'row_count', 'updated_at']);
    assert.ok(patch.body.csv.includes('Greeting,নতুন'));
    assert.ok(!('bn' in patch.body) && !('en' in patch.body) && !('lang' in patch.body));
  } finally { stubbed.restore(); }
});

test('Bangla and English wording or punctuation changes are rejected without a write', async () => {
  for (const language of ['bn', 'en']) {
    const files = fixture();
    let writes = 0;
    const stubbed = stub((url, init) => {
      if (url.includes('/rpc/dashboard_session')) return session;
      if (url.includes('/rest/v1/app_language_files') && init.method === 'PATCH') writes += 1;
      return files;
    });
    try {
      const response = await call('POST', '/api/studio/translations/import', {
        headers: sessionHeaders,
        body: {
          rows: [{
            key: 'Greeting',
            bpy: 'নতুন',
            bn: language === 'bn' ? 'Hello world!' : 'Hello world',
            en: language === 'en' ? 'Goodbye' : 'Hello',
          }],
        },
      });
      assert.equal(response.status, 400, language);
      assert.equal(response.body.error.code, 'read_only_language_changed');
      assert.match(response.body.error.message, /read-only/);
      assert.equal(writes, 0, `${language} mismatch must not reach PATCH`);
    } finally { stubbed.restore(); }
  }
});

test('the API refuses direct Bangla and English language targets', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    throw new Error(`A read-only target reached the database: ${url}`);
  });
  try {
    for (const language of ['bn', 'en']) {
      const response = await call('PATCH', `/api/studio/translations/${language}`, {
        headers: sessionHeaders,
        body: { rows: [{ key: 'Greeting', [language]: 'changed' }] },
      });
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, 'read_only_language');
    }
  } finally { stubbed.restore(); }
});

test('malformed CSV is a client error rather than a server failure', async () => {
  const stubbed = stub((url) => url.includes('/rpc/dashboard_session') ? session : fixture());
  try {
    const response = await call('POST', '/api/studio/translations/import', {
      headers: sessionHeaders,
      body: { csv: '#,bpy,bn,en,key\n1,"unterminated,Hello,Hello,Greeting' },
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'bad_request');
  } finally { stubbed.restore(); }
});

test('repeating a key cannot populate a blank read-only cell', async () => {
  for (const language of ['bn', 'en']) {
    const files = fixture();
    files[language === 'bn' ? 1 : 2].csv = 'key,value\n';
    let writes = 0;
    const stubbed = stub((url, init) => {
      if (url.includes('/rpc/dashboard_session')) return session;
      if (url.includes('/rest/v1/app_language_files') && init.method === 'PATCH') writes += 1;
      return files;
    });
    try {
      const response = await call('POST', '/api/studio/translations/import', {
        headers: sessionHeaders,
        body: {
          rows: [{
            key: 'Greeting',
            bpy: 'নতুন',
            bn: language === 'bn' ? 'Greeting' : 'Hello world',
            en: language === 'en' ? 'Greeting' : 'Hello',
          }],
        },
      });
      assert.equal(response.status, 400, language);
      assert.equal(response.body.error.code, 'read_only_language_changed');
      assert.equal(writes, 0);
    } finally { stubbed.restore(); }
  }
});

test('legacy implicit Bangla keys still work when they match stored values', async () => {
  const files = fixture();
  let writes = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/app_language_files') && init.method === 'PATCH') {
      writes += 1;
      return [{ ...files[0], ...JSON.parse(init.body) }];
    }
    return files;
  });
  try {
    const response = await call('POST', '/api/studio/translations/import', {
      headers: sessionHeaders,
      body: { csv: '#,bpy,bn,en\n1,নতুন,Hello world,Hello\n' },
    });
    assert.equal(response.status, 200);
    assert.equal(writes, 1);
  } finally { stubbed.restore(); }
});
