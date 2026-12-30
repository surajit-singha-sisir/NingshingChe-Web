'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'public/dashboard/assets/js/languages.js');
const escapeHTML = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('Download uses the refreshed templates without replacing saved edits', async () => {
  const { window, document } = parseHTML('<!doctype html><html><body><main id="root"></main></body></html>');
  const root = document.querySelector('#root');
  const savedKey = 'Choose your language · লাউখোল';
  const savedValue = 'Saved dashboard wording';
  const newKey = '{1} অনুসারী';
  let downloaded = null;
  const requests = [];

  const stored = [
    { lang: 'bn', label: 'বাংলা', csv: 'key,value\n', row_count: 0 },
    { lang: 'bpy', label: 'বিষ্ণুপ্রিয়া মণিপুরী', csv: 'key,value\n', row_count: 0 },
    { lang: 'en', label: 'English', csv: `key,value\n${savedKey},${savedValue}\n`, row_count: 1 }
  ];
  const NC = {
    utils: { escapeHTML, setButtonLoading: () => {} },
    components: {
      pageHeader: ({ actions = '' }) => actions,
      skeleton: () => '<div>Loading</div>',
      emptyState: ({ title = '' }) => `<div>${escapeHTML(title)}</div>`,
      tableShell: ({ head = '', body = '' }) => `<table><thead>${head}</thead><tbody>${body}</tbody></table>`,
      notice: (message) => `<div>${escapeHTML(message)}</div>`,
      toast: () => {}
    },
    api: {
      list: async () => ({ data: stored }),
      userMessage: (error, fallback) => fallback || error.message
    },
    views: {}
  };
  window.NC = NC;

  const originalCreateElement = document.createElement.bind(document);
  document.createElement = (tag, ...args) => {
    const element = originalCreateElement(tag, ...args);
    if (String(tag).toLowerCase() === 'a') element.click = () => {};
    return element;
  };
  const sandbox = {
    window,
    document,
    console,
    Blob,
    URL: {
      createObjectURL: (blob) => { downloaded = blob; return 'blob:language-download'; },
      revokeObjectURL: () => {}
    },
    fetch: async (url, options) => {
      requests.push({ url: String(url), options });
      const name = String(url).split('/').pop();
      if (!['bn.csv', 'en.csv', 'bpy.csv'].includes(name)) return { ok: false, status: 404 };
      return {
        ok: true,
        text: async () => fs.readFileSync(path.join(ROOT, 'public/dashboard/assets/lang', name), 'utf8')
      };
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT, 'utf8'), sandbox, { filename: 'languages.js' });

  await NC.views.languages.render(root);
  root.querySelector('[data-download]').dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.ok(downloaded, 'Download must create a CSV blob');
  const csv = await downloaded.text();
  assert.ok(csv.startsWith('#,bpy,bn,en,key\n'), 'the download keeps the spreadsheet header');
  assert.ok(csv.includes(newKey), 'the newly added app string must be in the download');
  assert.ok(csv.includes(savedValue), 'a saved dashboard edit must not be overwritten by a template');
  assert.ok(requests.every((request) => request.options.cache === 'no-store'), 'template reads must bypass the browser cache');
});
