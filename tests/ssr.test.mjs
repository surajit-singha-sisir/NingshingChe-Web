/**
 * Server-side rendering, tested on the bundle production actually loads.
 *
 * The point of SSR here is that a page arrives finished: data resolved, head
 * tags written, no skeleton in the HTML. These tests render real routes through
 * dist/server and check exactly that — with `fetch` stubbed, so no test ever
 * touches the database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = path.join(root, 'ssr-dist', 'entry-server.mjs');
const template = path.join(root, 'ssr-dist', 'template.mjs');
// dist/index.html is deliberately absent from the serverless build — Vercel
// would otherwise serve that empty shell instead of a rendered page — so the
// template module is the artefact that proves the build is complete.
const built = fs.existsSync(bundle) && fs.existsSync(template);
const skip = built ? false : 'run `npm run build` first: ssr-dist/ is generated';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-do-not-print';
process.env.AUTH_JWT_SECRET = 'test-secret-0123456789-abcdefghijklmnop';
process.env.IMGBB_API_KEY = 'test-imgbb-secret-do-not-print';

const calls = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  const body = [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
};

let entry = null;
async function renderer() {
  if (!entry) {
    entry = await import(pathToFileURL(bundle).href);
    const tpl = await import(pathToFileURL(template).href);
    entry.useTemplate(tpl.default);
  }
  return entry;
}

async function renderPage(url) {
  const app = await renderer();
  const result = await app.render(url);
  return { result, doc: app.document(result) };
}

test('the home page arrives rendered, with its head and its data state', { skip }, async () => {
  const { result, doc } = await renderPage('/');
  assert.equal(result.statusCode, 200);
  assert.ok(result.html.length > 1000, 'the app rendered real markup');
  assert.ok(result.html.includes('class="topbar"'), 'the header is in the HTML');
  assert.ok(result.html.includes('id="main"'), 'the main region is in the HTML');
  assert.ok(doc.includes('window.__NC_STATE__='), 'the responses to hydrate from are included');
  assert.ok(doc.includes('/api/public/home'), 'the home request is part of the state');
  assert.ok(!doc.includes('<!--app-html-->'), 'the shell placeholder was filled');
  assert.ok(!doc.includes('class="sk--hero"'), 'no skeleton is left in a rendered page');
  assert.ok(doc.includes('<title>'), 'a title tag is present');
  assert.match(doc, /<title>নিংশিং চে — বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ<\/title>/, 'the site name is not duplicated');
});

test('each route gets its own title, description and canonical', { skip }, async () => {
  const { doc } = await renderPage('/forum');
  assert.match(doc, /<title>[^<]*ফোরাম[^<]*<\/title>/);
  assert.match(doc, /rel="canonical" href="https:\/\/ningshingche\.com\/forum"/);
  assert.match(doc, /<meta property="og:url" content="https:\/\/ningshingche\.com\/forum">/);
  const { doc: contact } = await renderPage('/contact');
  assert.match(contact, /rel="canonical" href="https:\/\/ningshingche\.com\/contact"/);
  assert.match(contact, /<meta property="og:url" content="https:\/\/ningshingche\.com\/contact">/);
});

test('the information page has its own metadata and link directory', { skip }, async () => {
  const { doc } = await renderPage('/info');
  assert.match(doc, /<title>তথ্য ও লিংক \| নিংশিং চে<\/title>/);
  assert.ok(doc.includes('rel="canonical" href="https://ningshingche.com/info"'));
  assert.ok(doc.includes('পাঠকের অ্যাকাউন্ট'));
  assert.ok(doc.includes('/my-dashboard'));
});

test('detail pages use their own loaded title, description and image', { skip }, async () => {
  const originalFetch = globalThis.fetch;
  const articleRow = {
    id: 'article-1', title: 'পরীক্ষামূলক লেখা', slug: 'test', status: 'Publish',
    image: 'https://images.example.test/article.jpg', author_image: 'https://images.example.test/author.jpg',
    seo_description: 'লেখার নিজস্ব বর্ণনা।', sub_title: '', content: '<p>লেখার শরীর</p>',
    author_name: 'Test Author', category_title: 'সাহিত্য', tags: [], published_date: '2026-11-27',
    created_at: '2026-11-27T00:00:00Z',
  };
  const discussionRow = {
    id: '11111111-1111-1111-1111-111111111111', title: 'ফোরামের নিজস্ব আলোচনা',
    body: '<p>আলোচনার নিজস্ব বর্ণনা।</p>', cover_image_url: 'https://images.example.test/forum.jpg',
    status: 'Publish', author_name: 'পাঠক', created_at: '2026-11-27T00:00:00Z',
  };
  // Deliberately exceed the old 10,000-character cap: See more must not reveal
  // a truncated biography with an ellipsis in place of its actual ending.
  const biography = 'লেখকের বিস্তারিত বর্ণনা। '.repeat(500) + 'বর্ণনার শেষ লাইন।';
  const authorRow = {
    id: 'author-1', title: 'Test Author', image: 'https://images.example.test/author.jpg',
    designation: 'সম্পাদক', description: biography, is_verified: true, location: 'ঢাকা',
  };
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = url.includes('/rest/v1/blogs') ? [articleRow]
      : url.includes('/rest/v1/authors') ? [authorRow]
      : url.includes('/rest/v1/forum_discussions') ? [discussionRow] : [];
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  try {
    const { doc: article } = await renderPage('/2026/11/test.kehem');
    assert.match(article, /<title>পরীক্ষামূলক লেখা \| নিংশিং চে<\/title>/);
    assert.ok(article.includes('<meta property="og:title" content="পরীক্ষামূলক লেখা - Test Author">'));
    assert.ok(article.includes('<meta name="twitter:title" content="পরীক্ষামূলক লেখা - Test Author">'));
    assert.ok(article.includes('content="লেখার নিজস্ব বর্ণনা।"'));
    assert.ok(article.includes('property="og:image" content="https://images.example.test/article.jpg"'));
    assert.ok(article.includes('href="/author/Test%20Author"'), 'article bylines link to the author profile');

    const { doc: author } = await renderPage('/author/Test%20Author');
    assert.ok(author.includes('property="og:image" content="https://images.example.test/author.jpg"'));
    assert.ok(author.includes('content="Test Author — নিংশিং চে-র লেখা।"'), 'existing author metadata is preserved');
    assert.ok(author.includes('যাচাইকৃত লেখক'));
    assert.ok(author.includes('See more'));
    assert.ok(author.includes('বর্ণনার শেষ লাইন।'), 'the full biography is available for See more');

    authorRow.is_verified = false;
    const { doc: unverifiedAuthor } = await renderPage('/author/Test%20Author');
    assert.ok(!unverifiedAuthor.includes('যাচাইকৃত লেখক'), 'the badge is conditional on verified data');
    authorRow.is_verified = true;

    const { doc: forumList } = await renderPage('/forum');
    assert.ok(forumList.includes('https://images.example.test/forum.jpg'), 'forum rows include their thumbnail');
    assert.ok(forumList.includes('hidden gap-3 sm:grid sm:grid-cols-3'), 'aggregate counters are hidden on mobile');
    assert.ok(forumList.includes('hidden sm:inline-flex'), 'row counters are hidden on mobile');

    const { doc: topic } = await renderPage(`/forum/${discussionRow.id}`);
    assert.match(topic, /<title>ফোরামের নিজস্ব আলোচনা \| নিংশিং চে<\/title>/);
    assert.ok(topic.includes('content="আলোচনার নিজস্ব বর্ণনা।"'));
    assert.ok(topic.includes('property="og:image" content="https://images.example.test/forum.jpg"'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('category covers use category thumbnails instead of article covers', { skip }, async () => {
  const originalFetch = globalThis.fetch;
  const categoryCover = 'https://images.example.test/category-cover.jpg';
  const articleCover = 'https://images.example.test/latest-article.jpg';
  const articleRow = {
    id: 'article-1', title: 'Latest article', slug: 'latest-article', image: articleCover,
    category_title: 'News', category_slug: 'news', author_name: 'Editor', author_image: '',
    tags: [], published_date: '2026-12-01', created_at: '2026-12-01T00:00:00Z', seo_description: '',
  };
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const table = url.pathname.split('/').pop();
    const select = url.searchParams.get('select') || '';
    let body = [];
    if (table === 'categories') {
      body = [{ id: 'category-1', title: 'News', slug: 'news', thumbnail: categoryCover }];
    } else if (table === 'blogs') {
      if (url.searchParams.has('category_title')) body = [];
      else if (select === 'category_title,category_slug') body = [{ category_title: 'News', category_slug: 'news' }];
      else if (select === 'author_name,author_image') body = [];
      else body = [articleRow];
    }
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  try {
    const { doc: home } = await renderPage('/');
    const card = home.match(/<a href="\/category\/News" class="swiper-slide group overflow-hidden[\s\S]*?<\/a>/)?.[0] || '';
    assert.ok(card.includes(categoryCover), 'the home Category card uses categories.thumbnail');
    assert.ok(!card.includes(articleCover), 'the home Category card does not use the latest article cover');

    const { result, doc: category } = await renderPage('/category/News');
    assert.ok(category.includes(categoryCover), 'the category page displays its own thumbnail');
    assert.ok(!category.includes(articleCover), 'the category page does not substitute an article cover');
    assert.ok(result.head.includes(`property="og:image" content="${categoryCover}"`));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public pages have Facebook metadata and dashboards do not', { skip }, async () => {
  const { doc: publicDoc } = await renderPage('/forum');
  for (const key of ['og:title', 'og:description', 'og:type', 'og:url', 'og:site_name', 'og:locale', 'og:image', 'og:image:secure_url', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
    assert.ok(publicDoc.includes(`property="${key}"`) || publicDoc.includes(`name="${key}"`), `missing ${key}`);
  }

  for (const route of ['/my-dashboard', '/studio', '/studio/articles', '/studio/categories', '/studio/books', '/studio/music', '/studio/forum', '/studio/articles/new', '/studio/articles/article-1/edit']) {
    const { result, doc } = await renderPage(route);
    assert.equal(result.statusCode, 200, `${route} should render`);
    assert.doesNotMatch(doc, /<meta\s+(?:property|name)="(?:og:|twitter:|fb:|article:)/, `${route} must not have social metadata`);
    assert.match(doc, /<meta name="robots" content="noindex, nofollow">/);
    if (route === '/studio/articles/new') {
      assert.ok(doc.includes('New article'), 'the new-article editor must not render the 404 page');
      assert.doesNotMatch(doc, /পাতাটি পাওয়া যায়নি|The requested article could not be loaded/);
    }
    if (route === '/studio/categories') {
      assert.ok(doc.includes('Categories'), 'the category manager must render instead of the 404 page');
      assert.ok(doc.includes('New category'), 'the category manager includes its create action');
      assert.doesNotMatch(doc, /পাতাটি পাওয়া যায়নি|The requested article could not be loaded/);
    }
    if (route === '/studio/books') {
      assert.ok(doc.includes('Books'), 'the Books manager must render instead of the 404 page');
      assert.ok(doc.includes('New book'), 'the Books manager includes its create action');
      assert.doesNotMatch(doc, /পাতাটি পাওয়া যায়নি|The requested article could not be loaded/);
    }
    if (route === '/studio/music') {
      assert.ok(doc.includes('Music'), 'the Music manager must render instead of the 404 page');
      assert.ok(doc.includes('New track'), 'the Music manager includes its create action');
      assert.doesNotMatch(doc, /পাতাটি পাওয়া যায়নি|The requested article could not be loaded/);
    }
    if (route === '/studio/forum') {
      assert.ok(doc.includes('Forum management'), 'the Forum manager must render instead of the 404 page');
      assert.ok(doc.includes('New discussion'), 'the Forum manager includes its create action');
      assert.doesNotMatch(doc, /পাতাটি পাওয়া যায়নি|The requested article could not be loaded/);
    }
  }
});

test('an unknown path renders the 404 page and answers 404', { skip }, async () => {
  const { result } = await renderPage('/no-such-page');
  assert.equal(result.statusCode, 404);
});

test('the removed admin route renders the 404 page', { skip }, async () => {
  const { result } = await renderPage('/admin');
  assert.equal(result.statusCode, 404);
  assert.equal(result.state.includes('api/admin'), false, 'nothing from an admin route is serialised');
});

test('the login route remains available', { skip }, async () => {
  const { result, doc } = await renderPage('/login');
  assert.equal(result.statusCode, 200);
  assert.ok(result.html.includes('লগইন'));
  assert.match(doc, /rel="canonical" href="https:\/\/ningshingche\.com\/login"/);
});

test('the server only ever routes public reads', { skip }, async () => {
  calls.length = 0;
  await renderPage('/recent');
  assert.ok(calls.length > 0, 'the render read something');
  assert.ok(
    calls.every((url) => url.startsWith('https://example.supabase.co/')),
    'every read went to the database, not to an internal API path'
  );
});

test('article HTML is sanitised on the server, not stripped', { skip }, async () => {
  const app = await renderer();
  const out = app.sanitizeHtml(
    '<p>হ্যালো <strong>বন্ধু</strong></p><script>alert(1)</script><img src="javascript:x">' +
      '<a href="https://example.com">লিংক</a><h1>শিরোনাম</h1>'
  );
  assert.match(out, /হ্যালো/, 'the text survives — an empty body here would blank every article');
  assert.match(out, /<strong>বন্ধু<\/strong>/);
  assert.equal(/<script/i.test(out), false, 'no script survives');
  assert.equal(/javascript:/i.test(out), false, 'no javascript: URL survives');
  assert.match(out, /rel="noopener nofollow"/, 'outbound links are hardened');
  assert.match(out, /<h2>শিরোনাম<\/h2>/, 'an in-article h1 becomes an h2');
});

test('presentation MathML and LaTeX annotations survive sanitization safely', { skip }, async () => {
  const app = await renderer();
  const out = app.sanitizeHtml(
    '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block" onload="alert(1)">' +
      '<semantics><mrow><mfrac><mi>a</mi><mi>b</mi></mfrac><mo>=</mo><mi>x</mi></mrow>' +
      '<annotation encoding="application/x-tex">\\frac{a}{b}=x</annotation><script>alert(2)</script></semantics></math>' +
      '<math><mtext><img src="x" onerror="alert(3)"></mtext></math>'
  );
  assert.match(out, /<math[^>]*display="block"/);
  assert.match(out, /<mfrac>/);
  assert.match(out, /<annotation encoding="application\/x-tex">\\frac\{a\}\{b\}=x<\/annotation>/);
  assert.doesNotMatch(out, /<script|onload|onerror|javascript:/i);
});

test('no secret reaches the HTML', { skip }, async () => {
  const { doc } = await renderPage('/');
  assert.equal(doc.includes('test-service-role-key-do-not-print'), false);
  assert.equal(doc.includes('test-imgbb-secret-do-not-print'), false);
  assert.equal(doc.includes('IMGBB_API_KEY'), false);
  assert.equal(doc.includes('AUTH_JWT_SECRET'), false);
  assert.equal(doc.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
});
