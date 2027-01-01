import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.tmp-api', 'server');
if (!fs.existsSync(path.join(out, 'router.js'))) throw new Error('Run npm run test:api first');
const { handle } = await import(new URL(`file://${path.join(out, 'router.js')}`).href);
const { readEnv } = await import(new URL(`file://${path.join(out, 'env.js')}`).href);
const { readJsonBody, MAX_JSON_BODY_BYTES } = await import(new URL(`file://${path.join(out, 'body.js')}`).href);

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

const submissionRow = {
  id: 'submission-1', title: 'Reader title', content_title: 'Reader subtitle',
  thumbnail: 'https://images.example.test/reader.jpg', content: '<p>Reader body</p>',
  category_id: 'category-1', writer_name: 'Reader Writer', writer_designation: 'Contributor',
  writer_profile_image: '', writer_profile_delete_url: '', writer_profile_meta: {},
  writer_email: 'reader@example.test', writer_facebook: '', designation: '', address: '', phone: '',
  imgbb_delete_url: '', thumbnail_meta: {}, inline_media: [], tags: ['reader'], slug: 'reader-title',
  is_slider: false, is_feature: false, is_special_article: false,
  created_at: '2026-12-03T10:25:30Z', updated_at: '2026-12-03T12:47:39Z', reviewed_at: null,
  converted_blog_id: null, user_id: 'reader-1', seo_title: '', seo_description: '', status: 'Pending',
};

function call(method, route, options = {}) {
  return handle({
    method, path: route, query: {}, body: options.body,
    headers: options.headers || {}, ip: `test-${Math.random()}`,
  }, options.env || env);
}

function stub(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const result = typeof reply === 'function' ? reply(String(url), init, calls.length) : reply;
    if (result instanceof Response) return result;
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
const submissionSession = {
  ...validSession,
  user: { ...validSession.user, permissions: ['submissions'] },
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

test('JSON request bodies are parsed once and capped before upload processing', async () => {
  const valid = Readable.from([Buffer.from('{"image":"data:image/png;base64,'), Buffer.from('aW1hZ2U="}')]);
  assert.deepEqual(await readJsonBody(valid), { image: 'data:image/png;base64,aW1hZ2U=' });

  const oversized = Readable.from([Buffer.alloc(MAX_JSON_BODY_BYTES + 1)]);
  await assert.rejects(() => readJsonBody(oversized), (error) => {
    assert.equal(error.status, 413);
    assert.equal(error.code, 'payload_too_large');
    return true;
  });
});

test('the removed admin API remains unavailable', async () => {
  for (const route of ['/api/admin/rows', '/api/admin/schema', '/api/admin/audit']) {
    const response = await call('GET', route);
    assert.equal(response.status, 404);
  }
});

test('new article, tag, option, and upload routes all require a studio session', async () => {
  const stubbed = stub({});
  try {
    for (const [method, route] of [
      ['POST', '/api/studio/articles'],
      ['GET', '/api/studio/tags'],
      ['GET', '/api/studio/article-options'],
      ['POST', '/api/studio/categories'],
      ['POST', '/api/studio/uploads/imgbb'],
    ]) {
      const response = await call(method, route, { body: method === 'POST' ? {} : undefined });
      assert.equal(response.status, 401, `${method} ${route}`);
    }
    assert.equal(stubbed.calls.length, 0, 'anonymous requests must not reach the database or ImgBB');
  } finally { stubbed.restore(); }
});

test('creating an article writes only allow-listed blogs fields and preserves media metadata', async () => {
  let insertedPayload;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    if (init.method === 'POST' && url.includes('/rest/v1/blogs')) {
      insertedPayload = JSON.parse(init.body);
      return [{ ...articleRow, ...insertedPayload, id: 'article-new' }];
    }
    return [{ ...articleRow, ...insertedPayload, id: 'article-new' }];
  });
  try {
    const response = await call('POST', '/api/studio/articles', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-controlled',
        title: '  New article  ',
        slug: '',
        content: '<p>Body</p>',
        category_id: 'category-1',
        author_id: 'author-1',
        image: 'https://i.ibb.co/test/thumbnail.webp',
        imgbb_delete_url: 'https://ibb.co/delete/thumbnail',
        image_meta: { provider: 'imgbb', filename: 'thumbnail.webp', uploaded_at: null },
        inline_media: [{ url: 'https://i.ibb.co/test/inline.webp', uploaded_at: null }],
        tags: [' Tag one ', 'tag one', 'Tag two'],
        status: 'Draft',
        contact: 'discard me',
        writer_name: 'discard me',
        reviewed_at: 'discard me',
        converted_blog_id: 'discard me',
        user_id: 'discard me',
      },
    });
    assert.equal(response.status, 200);
    assert.ok(insertedPayload, 'the insert must reach blogs');
    assert.equal(insertedPayload.title, 'New article');
    assert.equal(insertedPayload.slug, 'new-article');
    assert.equal(insertedPayload.status, 'Draft');
    assert.equal(insertedPayload.published_date, null);
    assert.deepEqual(insertedPayload.tags, ['Tag one', 'Tag two']);
    assert.equal(insertedPayload.category_id, 'category-1');
    assert.equal(insertedPayload.author_id, 'author-1');
    assert.equal(insertedPayload.imgbb_delete_url, 'https://ibb.co/delete/thumbnail');
    assert.equal(insertedPayload.image_meta.provider, 'imgbb');
    assert.equal(insertedPayload.inline_media[0].uploaded_at, null);
    for (const field of ['id', 'created_at', 'contact', 'writer_name', 'reviewed_at', 'converted_blog_id', 'user_id', 'views_count', 'reading_time_minutes']) {
      assert.ok(!Object.prototype.hasOwnProperty.call(insertedPayload, field), `${field} must not be accepted`);
    }
    assert.equal(response.body.categoryId, 'category-1');
    assert.equal(response.body.authorId, 'author-1');
    assert.equal(response.body.imgbbDeleteUrl, 'https://ibb.co/delete/thumbnail');
    assert.equal(response.body.imageMeta.provider, 'imgbb');
    assert.equal(response.body.inlineMedia[0].url, 'https://i.ibb.co/test/inline.webp');
    const insert = stubbed.calls.find((entry) => entry.init.method === 'POST' && entry.url.includes('/rest/v1/blogs'));
    assert.equal(insert.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('automatic slugs get a suffix on collision but an explicit duplicate is a conflict', async () => {
  const insertPayloads = [];
  let inserts = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    if (init.method === 'POST' && url.includes('/rest/v1/blogs')) {
      const payload = JSON.parse(init.body);
      insertPayloads.push(payload);
      inserts += 1;
      if (inserts === 1) {
        return new Response(JSON.stringify({ code: '23505', message: 'duplicate slug' }), {
          status: 409, headers: { 'content-type': 'application/json' },
        });
      }
      return [{ ...articleRow, ...payload, id: 'article-new' }];
    }
    return [{ ...articleRow, ...insertPayloads.at(-1), id: 'article-new' }];
  });
  try {
    const automatic = await call('POST', '/api/studio/articles', {
      headers: sessionHeaders, body: { title: 'Same title', slug: '' },
    });
    assert.equal(automatic.status, 200);
    assert.deepEqual(insertPayloads.map((payload) => payload.slug), ['same-title', 'same-title-2']);

    inserts = 0;
    insertPayloads.length = 0;
    const explicit = await call('POST', '/api/studio/articles', {
      headers: sessionHeaders, body: { title: 'Another title', slug: 'same-title' },
    });
    assert.equal(explicit.status, 409);
    assert.equal(explicit.body.error.code, 'slug_taken');
    assert.equal(insertPayloads.length, 1, 'an explicit collision must not silently create another row');
  } finally { stubbed.restore(); }
});

test('creating an article requires a title before an insert', async () => {
  const stubbed = stub((url) => url.includes('/rpc/dashboard_session') ? validSession : []);
  try {
    const response = await call('POST', '/api/studio/articles', {
      headers: sessionHeaders, body: { content: '<p>Missing title</p>' },
    });
    assert.equal(response.status, 400);
    assert.equal(stubbed.calls.some((entry) => entry.init.method === 'POST' && entry.url.includes('/rest/v1/blogs')), false);
  } finally { stubbed.restore(); }
});

test('tag suggestions come only from published rows and are deduplicated', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    const offset = Number(new URL(url).searchParams.get('offset') || 0);
    if (offset === 0) return [
      { tags: ['Alpha', 'Beta', 'Alpha'] },
      { tags: ['alpha', 'Gamma'] },
    ];
    return [];
  });
  try {
    const response = await call('GET', '/api/studio/tags', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.items.find((item) => item.tag === 'Alpha'), { tag: 'Alpha', count: 2 });
    assert.deepEqual(response.body.items.find((item) => item.tag === 'Beta'), { tag: 'Beta', count: 1 });
    const read = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/blogs'));
    const url = new URL(read.url);
    assert.equal(url.searchParams.get('status'), 'eq.Publish');
    assert.equal(url.searchParams.get('select'), 'tags');
    assert.equal(read.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('article options expose categories and authors through the protected endpoint', async () => {
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    if (url.includes('/rest/v1/categories')) return [{ id: 'category-1', title: 'News', slug: 'news', thumbnail: 'https://images.example.test/news-category.jpg' }];
    if (url.includes('/rest/v1/authors')) return [{ id: 'author-1', title: 'Editor', image: '' }];
    return [];
  });
  try {
    const response = await call('GET', '/api/studio/article-options', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.categories, [{ id: 'category-1', title: 'News', slug: 'news', thumbnail: 'https://images.example.test/news-category.jpg' }]);
    assert.deepEqual(response.body.authors, [{ id: 'author-1', title: 'Editor', image: '' }]);
    assert.equal(response.body.canManageCategories, false);
  } finally { stubbed.restore(); }
});

test('category creation requires the categories permission', async () => {
  const stubbed = stub({ ...validSession, user: { ...validSession.user, permissions: ['blogs'] } });
  try {
    const response = await call('POST', '/api/studio/categories', {
      headers: sessionHeaders, body: { title: 'New category' },
    });
    assert.equal(response.status, 403);
    assert.equal(stubbed.calls.length, 1, 'a forbidden category write must not reach the database');
  } finally { stubbed.restore(); }
});

test('category creation inserts only allow-listed fields and returns the new category', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['blogs', 'categories'] } };
  let insertedPayload;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url.includes('/rest/v1/categories') && init.method === 'POST') {
      insertedPayload = JSON.parse(init.body);
      return [{ id: 'category-new', ...insertedPayload }];
    }
    return [];
  });
  try {
    const response = await call('POST', '/api/studio/categories', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-controlled', title: '  New   category  ', slug: '',
        sub_title: '  Description  ', icon_name: 'layer-group', unknown: 'discard me',
      },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(insertedPayload, {
      title: 'New category', sub_title: 'Description', slug: 'new-category', icon_name: 'layer-group',
    });
    assert.equal(response.body.id, 'category-new');
    assert.equal(response.body.title, 'New category');
    assert.equal(response.body.slug, 'new-category');
    const insert = stubbed.calls.find((entry) => entry.init.method === 'POST' && entry.url.includes('/rest/v1/categories'));
    assert.equal(insert.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('category creation rejects a duplicate slug without inserting', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url.includes('/rest/v1/categories')) return [{ id: 'category-existing' }];
    return [];
  });
  try {
    const response = await call('POST', '/api/studio/categories', {
      headers: sessionHeaders, body: { title: 'Existing category', slug: 'existing-category' },
    });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'category_exists');
    assert.equal(stubbed.calls.some((entry) => entry.init.method === 'POST' && entry.url.includes('/rest/v1/categories')), false);
  } finally { stubbed.restore(); }
});

test('category listing requires authentication and the categories permission', async () => {
  const anonymous = stub({});
  try {
    const response = await call('GET', '/api/studio/categories');
    assert.equal(response.status, 401);
    assert.equal(anonymous.calls.length, 0);
  } finally { anonymous.restore(); }

  const denied = stub({ ...validSession, user: { ...validSession.user, permissions: ['blogs'] } });
  try {
    const response = await call('GET', '/api/studio/categories', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(denied.calls.length, 1, 'a forbidden category list must not query categories');
  } finally { denied.restore(); }
});

test('category listing returns every editable field through the protected session', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  const row = {
    id: 'category-1', title: 'News', slug: 'news', sub_title: 'Latest stories',
    icon_name: 'newspaper', thumbnail: 'https://images.example.test/news-category.jpg',
  };
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url.includes('/rest/v1/categories')) {
      const offset = Number(new URL(url).searchParams.get('offset') || 0);
      return offset === 0 ? [row] : [];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('GET', '/api/studio/categories', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 1);
    assert.deepEqual(response.body.items, [{
      id: 'category-1', title: 'News', slug: 'news', subTitle: 'Latest stories',
      iconName: 'newspaper', thumbnail: 'https://images.example.test/news-category.jpg',
    }]);
    const read = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/categories'));
    const url = new URL(read.url);
    assert.equal(url.searchParams.get('select'), 'id,title,slug,sub_title,icon_name,thumbnail');
    assert.equal(url.searchParams.get('order'), 'title.asc,id.asc');
    assert.equal(read.init.headers['x-dashboard-session'], 'retained-session-token');
  } finally { stubbed.restore(); }
});

test('category updates allow every editable field but no attacker-controlled columns', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  let patchedPayload;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url.includes('/rest/v1/categories') && (!init.method || init.method === 'GET')) return [];
    if (init.method === 'PATCH' && url.includes('/rest/v1/categories')) {
      patchedPayload = JSON.parse(init.body);
      return [{
        id: 'category-1', title: 'News', slug: 'news', sub_title: '', icon_name: 'layer-group',
        thumbnail: '', ...patchedPayload,
      }];
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('PATCH', '/api/studio/categories/category-1', {
      headers: sessionHeaders,
      body: {
        id: 'attacker-controlled', title: '  Updated   category  ', slug: 'Updated Category',
        sub_title: '  Updated subtitle  ', icon_name: 'newspaper',
        thumbnail: 'https://images.example.test/updated.jpg', unknown: 'discard me',
      },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(patchedPayload, {
      title: 'Updated category', slug: 'updated-category', sub_title: 'Updated subtitle',
      icon_name: 'newspaper', thumbnail: 'https://images.example.test/updated.jpg',
    });
    assert.equal(response.body.title, 'Updated category');
    assert.equal(response.body.slug, 'updated-category');
    assert.equal(response.body.subTitle, 'Updated subtitle');
    assert.equal(response.body.iconName, 'newspaper');
    const duplicateCheck = stubbed.calls.find((entry) => entry.url.includes('/rest/v1/categories') && entry.init.method !== 'PATCH');
    assert.equal(new URL(duplicateCheck.url).searchParams.get('id'), 'neq.category-1');
    assert.equal(stubbed.calls.some((entry) => entry.url.includes('/rest/v1/blogs')), false, 'article snapshots stay in the database trigger');
  } finally { stubbed.restore(); }
});

test('category updates reject a duplicate slug without patching', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url.includes('/rest/v1/categories')) return [{ id: 'category-other' }];
    return [];
  });
  try {
    const response = await call('PATCH', '/api/studio/categories/category-1', {
      headers: sessionHeaders, body: { slug: 'existing-category' },
    });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'category_exists');
    assert.equal(stubbed.calls.some((entry) => entry.init.method === 'PATCH'), false);
  } finally { stubbed.restore(); }
});

test('category management does not expose a delete route', async () => {
  const stubbed = stub({});
  try {
    const response = await call('DELETE', '/api/studio/categories/category-1', { headers: sessionHeaders });
    assert.equal(response.status, 404);
    assert.equal(stubbed.calls.length, 0);
  } finally { stubbed.restore(); }
});

test('category thumbnail updates are allow-listed and require the categories permission', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  let patchedPayload;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (init.method === 'PATCH' && url.includes('/rest/v1/categories')) {
      patchedPayload = JSON.parse(init.body);
      return [{ id: 'category-1', title: 'News', slug: 'news', sub_title: '', icon_name: 'layer-group', ...patchedPayload }];
    }
    return [];
  });
  try {
    const response = await call('PATCH', '/api/studio/categories/category-1', {
      headers: sessionHeaders,
      body: { thumbnail: 'https://images.example.test/news-category.jpg', unknown: 'discard me' },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(patchedPayload, { thumbnail: 'https://images.example.test/news-category.jpg' });
    assert.equal(response.body.thumbnail, 'https://images.example.test/news-category.jpg');
    const patch = stubbed.calls.find((entry) => entry.init.method === 'PATCH');
    assert.equal(new URL(patch.url).searchParams.get('id'), 'eq.category-1');
  } finally { stubbed.restore(); }

  const forbiddenStub = stub({ ...validSession, user: { ...validSession.user, permissions: ['blogs'] } });
  try {
    const response = await call('PATCH', '/api/studio/categories/category-1', {
      headers: sessionHeaders, body: { thumbnail: 'https://images.example.test/news-category.jpg' },
    });
    assert.equal(response.status, 403);
    assert.equal(forbiddenStub.calls.length, 1, 'a forbidden category update must not reach the database');
  } finally { forbiddenStub.restore(); }
});

test('ImgBB upload is server-side, authenticated, and returns safe metadata', async () => {
  const secret = 'test-imgbb-secret';
  let providerCalls = 0;
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return validSession;
    if (url === 'https://api.imgbb.com/1/upload') {
      providerCalls += 1;
      assert.equal(init.method, 'POST');
      assert.ok(init.body instanceof FormData);
      assert.equal(init.body.get('key'), secret);
      assert.ok(!url.includes(secret));
      return {
        success: true,
        data: {
          url: 'https://i.ibb.co/test/photo.webp',
          display_url: 'https://i.ibb.co/test/photo.webp',
          delete_url: 'https://ibb.co/delete/photo',
          size: 123,
          time: 1760000000,
          image: { filename: 'photo.webp', mime: 'image/webp' },
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: secret },
      body: {
        image: `data:image/webp;base64,${Buffer.from('compressed-image').toString('base64')}`,
        filename: 'photo.webp',
      },
    });
    assert.equal(response.status, 200);
    assert.equal(providerCalls, 1);
    assert.equal(response.body.url, 'https://i.ibb.co/test/photo.webp');
    assert.equal(response.body.delete_url, 'https://ibb.co/delete/photo');
    assert.equal(response.body.image_meta.provider, 'imgbb');
    assert.equal(response.body.image_meta.filename, 'photo.webp');
    assert.equal(response.body.image_meta.size, 123);
    assert.ok(!JSON.stringify(response.body).includes(secret));
  } finally { stubbed.restore(); }
});

test('category managers can use the existing image uploader', async () => {
  const categorySession = { ...validSession, user: { ...validSession.user, permissions: ['categories'] } };
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return categorySession;
    if (url === 'https://api.imgbb.com/1/upload') {
      return {
        success: true,
        data: {
          url: 'https://i.ibb.co/test/category.webp', display_url: 'https://i.ibb.co/test/category.webp',
          delete_url: '', size: 123, time: 1760000000, image: { filename: 'category.webp', mime: 'image/webp' },
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: 'test-imgbb-secret' },
      body: { image: 'data:image/webp;base64,aW1hZ2U=', filename: 'category.webp' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.url, 'https://i.ibb.co/test/category.webp');
  } finally { stubbed.restore(); }
});

test('ImgBB upload fails closed when its server variable is missing or permission is absent', async () => {
  const missing = stub((url) => url.includes('/rpc/dashboard_session') ? validSession : []);
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: '' },
      body: { image: 'data:image/png;base64,aW1hZ2U=' },
    });
    assert.equal(response.status, 503);
    assert.deepEqual(response.body.error.details.missing, ['IMGBB_API_KEY']);
    assert.equal(missing.calls.some((entry) => entry.url.includes('imgbb.com')), false);
  } finally { missing.restore(); }

  const forbiddenStub = stub({ ...validSession, user: { ...validSession.user, permissions: [] } });
  try {
    const response = await call('POST', '/api/studio/uploads/imgbb', {
      headers: sessionHeaders,
      env: { ...env, imgbbApiKey: 'test-imgbb-secret' },
      body: { image: 'data:image/png;base64,aW1hZ2U=' },
    });
    assert.equal(response.status, 403);
    assert.equal(forbiddenStub.calls.some((entry) => entry.url.includes('imgbb.com')), false);
  } finally { forbiddenStub.restore(); }
});

test('user article routes require a retained session and the submissions permission', async () => {
  const anonymous = await call('GET', '/api/studio/user-articles');
  assert.equal(anonymous.status, 401);

  const stubbed = stub(validSession);
  try {
    const response = await call('GET', '/api/studio/user-articles', { headers: sessionHeaders });
    assert.equal(response.status, 403);
    assert.equal(stubbed.calls.length, 1, 'a forbidden request must not read submissions');
  } finally { stubbed.restore(); }
});

test('user article list reads every submitted_blogs page without reader filters or a 30-row cap', async () => {
  const { content: _content, inline_media: _inlineMedia, thumbnail_meta: _thumbnailMeta, ...listRow } = submissionRow;
  const allRows = Array.from({ length: 62 }, (_, index) => ({
    ...listRow,
    id: `submission-${index + 1}`,
    title: `Reader article ${index + 1}`,
    user_id: `reader-${index % 3}`,
    status: index % 2 ? 'Pending' : 'Published',
  }));
  const offsets = [];
  const stubbed = stub((url) => {
    if (url.includes('/rpc/dashboard_session')) return submissionSession;
    const parsed = new URL(url);
    assert.ok(parsed.pathname.endsWith('/rest/v1/submitted_blogs'));
    assert.equal(parsed.searchParams.get('user_id'), null);
    assert.equal(parsed.searchParams.get('status'), null);
    assert.ok(!parsed.searchParams.get('select').split(',').includes('content'));
    const offset = Number(parsed.searchParams.get('offset') || 0);
    offsets.push(offset);
    return allRows.slice(offset, offset + 50);
  });
  try {
    const response = await call('GET', '/api/studio/user-articles', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.body.total, 62);
    assert.equal(response.body.items.length, 62);
    assert.equal(response.body.items[0].content, '');
    assert.equal(response.body.items[0].writerName, 'Reader Writer');
    assert.deepEqual(offsets, [0, 50, 62]);
    assert.ok(stubbed.calls.filter((entry) => entry.url.includes('/rest/v1/submitted_blogs'))
      .every((entry) => new URL(entry.url).searchParams.get('limit') === '200'));
  } finally { stubbed.restore(); }
});

test('user article updates are allow-listed and always patch submitted_blogs', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return submissionSession;
    return [{ ...submissionRow, title: 'Changed reader title' }];
  });
  try {
    const response = await call('PATCH', '/api/studio/user-articles/submission-1', {
      headers: sessionHeaders,
      body: {
        title: 'Changed reader title', content_title: 'Updated subtitle', writer_name: 'Updated Writer',
        status: 'Reviewed', user_id: 'attacker', converted_blog_id: 'attacker', created_at: 'attacker', unknown: 'discard',
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.title, 'Changed reader title');
    const patch = stubbed.calls.find((entry) => entry.init.method === 'PATCH');
    assert.ok(patch);
    assert.ok(new URL(patch.url).pathname.endsWith('/rest/v1/submitted_blogs'));
    assert.equal(new URL(patch.url).searchParams.get('id'), 'eq.submission-1');
    assert.deepEqual(JSON.parse(patch.init.body), {
      title: 'Changed reader title', content_title: 'Updated subtitle', writer_name: 'Updated Writer', status: 'Reviewed',
    });
    assert.ok(!stubbed.calls.some((entry) => new URL(entry.url).pathname.endsWith('/rest/v1/blogs')));
  } finally { stubbed.restore(); }
});

test('user article deletion is confined to submitted_blogs and validates moderation status', async () => {
  const stubbed = stub((url, init) => {
    if (url.includes('/rpc/dashboard_session')) return submissionSession;
    if (init.method === 'DELETE') return [{ id: 'submission-1' }];
    return [submissionRow];
  });
  try {
    const invalid = await call('PATCH', '/api/studio/user-articles/submission-1', {
      headers: sessionHeaders, body: { status: 'Publish' },
    });
    assert.equal(invalid.status, 400);
    assert.equal(stubbed.calls.some((entry) => entry.init.method === 'PATCH'), false);

    const response = await call('DELETE', '/api/studio/user-articles/submission-1', { headers: sessionHeaders });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { ok: true, id: 'submission-1' });
    const remove = stubbed.calls.find((entry) => entry.init.method === 'DELETE');
    assert.ok(remove);
    assert.ok(new URL(remove.url).pathname.endsWith('/rest/v1/submitted_blogs'));
    assert.equal(new URL(remove.url).searchParams.get('id'), 'eq.submission-1');
    assert.ok(!stubbed.calls.some((entry) => new URL(entry.url).pathname.endsWith('/rest/v1/blogs')));
  } finally { stubbed.restore(); }
});
