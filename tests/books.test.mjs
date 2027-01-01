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
    permissions: ['books'],
  },
};

function call(method, route, options = {}) {
  return handle({
    method, path: route, query: {}, body: options.body,
    headers: options.headers || {}, ip: `book-test-${Math.random()}`,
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
      headers: { get: (name) => name.toLowerCase() === 'content-range' ? '0-0/1' : null },
      json: async () => result,
    };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function book(overrides = {}) {
  return {
    id: 'book-1', title: 'Book One', image: 'https://images.example.test/book.jpg',
    imgbb_delete_url: '', image_meta: {}, book_published_date: '2026-01-02',
    link: 'https://example.test/book.pdf', file_provider: 'url', file_storage_path: '',
    author_or_editor: 'Editor', edition: 'First', category: 'Poetry', page_count: 120,
    file_size_mb: 4.5, description: 'A book description',
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

test('book endpoints require authentication and the books permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/books');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...session, user: { ...session.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/books', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden read must not query pdf_books');
  } finally { denied.restore(); }
});

test('book list reads pdf_books and maps both file providers', async () => {
  const rows = [
    book(),
    book({
      id: 'book-2', title: 'Stored Book', file_provider: 'supabase-storage',
      file_storage_path: '2026/stored.pdf',
      link: 'https://example.supabase.co/storage/v1/object/public/pdf-books/2026/stored.pdf',
    }),
  ];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books')) return rows;
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/books', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 2);
    assert.equal(response.body.items[0].fileProvider, 'url');
    assert.equal(response.body.items[1].fileProvider, 'supabase-storage');
    assert.equal(response.body.items[1].fileStoragePath, '2026/stored.pdf');
    assert.equal(response.body.items[0].pageCount, 120);
    assert.equal('imgbbDeleteUrl' in response.body.items[0], false);
    const read = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/pdf_books'));
    assert.equal(read.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('URL book creation is allow-listed and keeps an external PDF link', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...book(), ...inserted, id: 'book-new' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/books', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-id', title: '  New   Book  ', fileProvider: 'url',
        link: 'https://example.test/new.pdf', fileStoragePath: '',
        publishedDate: '2026-02-03', pageCount: 88, fileSizeMb: 7.25,
        authorOrEditor: 'Editor', edition: 'Second', category: 'Essay',
        description: '<p>A useful description</p>', unknown: 'discard me',
      },
    });
    assert.equal(response.status, 200);
    assert.equal(inserted.title, 'New Book');
    assert.equal(inserted.file_provider, 'url');
    assert.equal(inserted.file_storage_path, '');
    assert.equal(inserted.link, 'https://example.test/new.pdf');
    assert.equal(inserted.book_published_date, '2026-02-03');
    assert.equal(inserted.page_count, 88);
    assert.equal(inserted.file_size_mb, 7.25);
    assert.equal(inserted.description, 'A useful description');
    assert.equal('id' in inserted, false);
    assert.equal('unknown' in inserted, false);
    assert.equal(response.body.id, 'book-new');
  } finally { stubbed.restore(); }
});

test('Storage book creation writes the path and a usable public URL', async () => {
  let inserted;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return [{ ...book(), ...inserted, id: 'book-stored' }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/books', {
      headers: sessionHeaders,
      body: {
        title: 'Stored Book', file_provider: 'supabase-storage',
        file_storage_path: '2026/stored.pdf', link: 'https://attacker.invalid/ignored.pdf',
        file_size_mb: 1.25,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(inserted.file_provider, 'supabase-storage');
    assert.equal(inserted.file_storage_path, '2026/stored.pdf');
    assert.equal(inserted.link, 'https://example.supabase.co/storage/v1/object/public/pdf-books/2026/stored.pdf');
    assert.equal(response.body.fileStoragePath, '2026/stored.pdf');
  } finally { stubbed.restore(); }
});

test('book updates preserve the existing file and reject unknown fields', async () => {
  let patched;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'GET') return [book()];
    if (url.includes('/rest/v1/pdf_books') && init.method === 'PATCH') {
      patched = JSON.parse(init.body);
      return [{ ...book(), ...patched }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/books/book-1', {
      headers: sessionHeaders,
      body: { title: 'Updated Book', unknown: 'discard me' },
    });
    assert.equal(response.status, 200);
    assert.equal(patched.title, 'Updated Book');
    assert.equal(patched.file_provider, 'url');
    assert.equal(patched.link, 'https://example.test/book.pdf');
    assert.equal('unknown' in patched, false);
    assert.equal(typeof patched.updated_at, 'string');
    assert.equal(response.body.title, 'Updated Book');
    const update = stubbed.calls.find((entry) => entry.init.method === 'PATCH');
    assert.equal(new URL(update.url).searchParams.get('id'), 'eq.book-1');
  } finally { stubbed.restore(); }
});

test('invalid book input is rejected before a database write', async () => {
  let writes = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && ['POST', 'PATCH'].includes(init.method)) writes += 1;
    return [];
  });
  try {
    const cases = [
      { title: ' ' },
      { title: 'Bad URL', fileProvider: 'url', link: 'javascript:alert(1)' },
      { title: 'Bad path', fileProvider: 'supabase-storage', fileStoragePath: '../secret.pdf' },
      { title: 'Too large', fileProvider: 'supabase-storage', fileStoragePath: '2026/large.pdf', fileSizeMb: 33 },
      { title: 'Missing file', fileProvider: 'url', link: '' },
    ];
    for (const body of cases) {
      const response = await call('POST', '/api/studio/books', { headers: sessionHeaders, body });
      assert.equal(response.status, 400, JSON.stringify(body));
    }
    assert.equal(writes, 0);
  } finally { stubbed.restore(); }
});

test('books editors can use the existing cover image uploader', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url === 'https://api.imgbb.com/1/upload') {
      return {
        success: true,
        data: {
          url: 'https://i.ibb.co/test/book.webp', display_url: 'https://i.ibb.co/test/book.webp',
          delete_url: '', size: 123, time: 1760000000, image: { filename: 'book.webp', mime: 'image/webp' },
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: 'test-imgbb-secret' },
      body: { image: 'data:image/webp;base64,aW1hZ2U=', filename: 'book.webp' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.url, 'https://i.ibb.co/test/book.webp');
  } finally { stubbed.restore(); }
});

test('book deletion removes the record and cleans up its uploaded PDF', async () => {
  const current = book({
    file_provider: 'supabase-storage', file_storage_path: '2026/stored.pdf',
    link: 'https://example.supabase.co/storage/v1/object/public/pdf-books/2026/stored.pdf',
  });
  let deleted = false;
  let storageBody;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'GET') return [current];
    if (url.includes('/rest/v1/pdf_books') && init.method === 'DELETE') {
      deleted = true;
      return [current];
    }
    if (url === 'https://example.supabase.co/storage/v1/object/pdf-books' && init.method === 'DELETE') {
      storageBody = JSON.parse(init.body);
      return { message: 'success' };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/books/book-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'book-1', storageDeleted: true });
    assert.equal(deleted, true);
    assert.deepEqual(storageBody, { prefixes: ['2026/stored.pdf'] });
    const storageCall = stubbed.calls.find((entry) => entry.url.endsWith('/storage/v1/object/pdf-books'));
    assert.equal(storageCall.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('URL book deletion does not attempt Storage cleanup', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'GET') return [book()];
    if (url.includes('/rest/v1/pdf_books') && init.method === 'DELETE') return [book()];
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/books/book-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'book-1', storageDeleted: null });
  } finally { stubbed.restore(); }
});

test('a Storage cleanup failure is reported without restoring the deleted record', async () => {
  const current = book({ file_provider: 'supabase-storage', file_storage_path: '2026/stored.pdf' });
  let deleted = false;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'GET') return [current];
    if (url.includes('/rest/v1/pdf_books') && init.method === 'DELETE') {
      deleted = true;
      return [current];
    }
    if (url.endsWith('/storage/v1/object/pdf-books') && init.method === 'DELETE') {
      return new Response(JSON.stringify({ message: 'Storage unavailable' }), { status: 503 });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('DELETE', '/api/studio/books/book-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(deleted, true);
    assert.equal(response.body.storageDeleted, false);
  } finally { stubbed.restore(); }
});

test('a database delete failure does not delete the Storage object', async () => {
  const current = book({ file_provider: 'supabase-storage', file_storage_path: '2026/stored.pdf' });
  let storageCalls = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return session;
    if (url.includes('/rest/v1/pdf_books') && init.method === 'GET') return [current];
    if (url.includes('/rest/v1/pdf_books') && init.method === 'DELETE') {
      return new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 503 });
    }
    if (url.endsWith('/storage/v1/object/pdf-books')) storageCalls += 1;
    return [];
  });
  try {
    const response = await call('DELETE', '/api/studio/books/book-1', { headers: sessionHeaders });
    assert.equal(response.status, 502);
    assert.equal(storageCalls, 0);
  } finally { stubbed.restore(); }
});
