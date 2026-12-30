'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const DASH = path.join(__dirname, '..', 'public', 'dashboard', 'assets', 'js');
const dashboardSource = fs.readFileSync(path.join(DASH, 'dashboard.js'), 'utf8');

const escapeHTML = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const defaultAllowed = [
  'books', 'music', 'submissions', 'forum', 'blogs', 'comments', 'authors',
  'categories', 'galleries', 'videos', 'registered-users'
];

function loadDashboard({ allowed = defaultAllowed, rows = {}, bookRows = [], bookError = null } = {}) {
  const { window, document } = parseHTML('<!doctype html><html><body><main id="app"></main></body></html>');
  const routes = [];
  const rpcCalls = [];
  const NC = {
    utils: {
      escapeHTML,
      formatDate: (value) => String(value || ''),
      relativeTime: () => 'just now',
      groupMonthly: () => [],
      number: (value) => Number(value || 0).toLocaleString('en-US'),
      routeTo: (route, params) => routes.push({ route, params }),
      getHashRoute: () => ({ route: 'dashboard' })
    },
    components: {
      pageHeader: ({ title = '' }) => `<h1>${escapeHTML(title)}</h1>`,
      statusBadge: (status) => `<span class="status">${escapeHTML(status)}</span>`,
      emptyState: ({ title = '' }) => `<div class="empty">${escapeHTML(title)}</div>`,
      skeleton: () => '<div class="skeleton">Loading</div>',
      notice: (message) => `<div class="notice">${escapeHTML(message)}</div>`
    },
    auth: { canAccess: (key) => allowed.includes(key) },
    state: { session: { user: { name: 'Editor' } } },
    api: {
      list: async (key) => {
        const data = rows[key] || [];
        return { data, count: data.length };
      },
      count: async (key, filters) => (rows[key] || []).filter((item) => (
        Object.entries(filters).every(([field, value]) => item[field] === value)
      )).length,
      rpc: async (name) => {
        rpcCalls.push(name);
        if (name === 'dashboard_book_submissions') {
          if (bookError) throw bookError;
          return bookRows;
        }
        throw new Error(`Unexpected RPC: ${name}`);
      },
      schemaHint: () => null,
      userMessage: (error, fallback) => fallback || error.message
    },
    crud: {
      isStaleNavigation: () => false,
      handleLoadError: (_container, error) => { throw error; }
    },
    views: {}
  };
  window.NC = NC;
  const sandbox = { window, document, console, URLSearchParams, Promise, setTimeout, clearTimeout };
  vm.createContext(sandbox);
  vm.runInContext(dashboardSource, sandbox, { filename: 'dashboard.js' });
  return { NC, window, document, container: document.querySelector('#app'), routes, rpcCalls };
}

const timestamp = '2026-12-27T00:00:00Z';
const reviewRows = {
  music: [{ id: 'song-1', title: 'Reader song', status: 'Pending', created_at: timestamp }],
  submissions: [{ id: 'article-1', title: 'Reader article', status: 'Pending', created_at: timestamp }],
  forum: [{ id: 'thread-1', title: 'Reader thread', status: 'Draft', replies_count: 0, created_at: timestamp }]
};

test('the overview exposes all four approval queues through their existing routes', async () => {
  const h = loadDashboard({ rows: reviewRows, bookRows: [{ id: 'book-1' }, { id: 'book-2' }] });
  await h.NC.views.dashboard.render(h.container, { params: new URLSearchParams() });

  const text = h.container.textContent;
  assert.match(text, /reader book submissions awaiting approval/);
  assert.match(text, /reader song uploads awaiting approval/);
  assert.match(text, /new article submissions to review/);
  assert.match(text, /reader discussions awaiting approval/);
  assert.equal(h.rpcCalls.filter((name) => name === 'dashboard_book_submissions').length, 1);

  const expected = [
    ['books', 'Pending', '2'],
    ['music', 'Pending', '1'],
    ['submissions', 'Pending', '1'],
    ['forum', 'Draft', '1']
  ];
  for (const [route, filter, count] of expected) {
    const button = h.container.querySelector(`[data-attention-route="${route}"][data-attention-filter="${filter}"]`);
    assert.ok(button, `${route} queue link is missing`);
    assert.equal(button.querySelector('strong').textContent, count);
    button.dispatchEvent(new h.window.Event('click', { bubbles: true }));
  }
  assert.deepEqual(h.routes.map(({ route, params }) => ({ route, filter: params.filter })), expected.map(([route, filter]) => ({ route, filter })));
});

test('a draft discussion is awaiting approval, not mislabeled as hidden', async () => {
  const h = loadDashboard({ rows: reviewRows });
  await h.NC.views.dashboard.render(h.container, { params: new URLSearchParams() });
  const thread = h.container.querySelector('[data-forum-thread="thread-1"]');
  assert.ok(thread);
  assert.match(thread.textContent, /Awaiting approval/);
  assert.doesNotMatch(thread.textContent, /Hidden/);
});

test('queue visibility and book RPC use the same permission boundary', async () => {
  const h = loadDashboard({ allowed: ['music'], rows: reviewRows, bookRows: [{ id: 'book-1' }] });
  await h.NC.views.dashboard.render(h.container, { params: new URLSearchParams() });
  assert.equal(h.rpcCalls.includes('dashboard_book_submissions'), false);
  assert.ok(h.container.querySelector('[data-attention-route="music"][data-attention-filter="Pending"]'));
  assert.equal(h.container.querySelector('[data-attention-route="books"]'), null);
  assert.equal(h.container.querySelector('[data-attention-route="submissions"]'), null);
  assert.equal(h.container.querySelector('[data-attention-route="forum"][data-attention-filter="Draft"]'), null);
});

test('a failed book queue is an error, never a false all-clear', async () => {
  const h = loadDashboard({ allowed: ['books'], bookError: new Error('permission denied') });
  await h.NC.views.dashboard.render(h.container, { params: new URLSearchParams() });
  assert.match(h.container.textContent, /Some queues could not be loaded/);
  assert.doesNotMatch(h.container.textContent, /Editorial queue is clear/);
});

function loadMusicPage() {
  const { window, document } = parseHTML('<!doctype html><html><body><main id="app"></main></body></html>');
  const states = [];
  class ListState {
    constructor() { this.filters = {}; this.records = []; states.push(this); }
    setFilter(key, value) { this.filters[key] = value; return this; }
    setRecords(records) { this.records = records; return this; }
  }
  const NC = {
    utils: {
      escapeHTML, formatDate: (value) => String(value || ''), formData: () => ({}),
      validateFields: () => true, debounce: (fn) => fn, safeImage: () => ''
    },
    components: {
      pageHeader: ({ actions = '' }) => actions, skeleton: () => '<div>Loading</div>',
      toast: () => {}, confirm: async () => true
    },
    importer: { bulkButton: () => '', bindBulk: () => {} },
    crud: { ListState, isStaleNavigation: () => true, handleLoadError: (_root, error) => { throw error; } },
    api: { list: async () => ({ data: [], count: 0 }) },
    views: {}
  };
  window.NC = NC;
  const sandbox = { window, document, console, URLSearchParams, Promise, setTimeout, clearTimeout };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DASH, 'music.js'), 'utf8'), sandbox, { filename: 'music.js' });
  const container = document.querySelector('#app');
  // linkedom exposes a getter-only select.value; browsers provide a setter.
  const querySelector = container.querySelector.bind(container);
  container.querySelector = (selector) => {
    const element = querySelector(selector);
    if (selector === '[data-music-status]' && element && !Object.getOwnPropertyDescriptor(element, 'value')) {
      Object.defineProperty(element, 'value', { configurable: true, writable: true, value: element.value });
    }
    return element;
  };
  return { NC, container, states };
}

test('the song queue link opens the existing Pending review filter', async () => {
  const h = loadMusicPage();
  await h.NC.views.music.render(h.container, { params: new URLSearchParams('filter=Pending') });
  assert.equal(h.container.querySelector('[data-music-status]').value, 'Pending');
  assert.equal(h.states.length, 1);
  const filter = h.states[0].filters.status;
  assert.equal(typeof filter, 'function');
  assert.equal(filter(null, { status: 'Pending' }), true);
  assert.equal(filter(null, { status: 'Published' }), false);
});
