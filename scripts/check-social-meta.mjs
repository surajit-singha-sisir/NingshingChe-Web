// Validate crawler-facing HTML produced by the static metadata build.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name === 'index.html' ? [path] : [];
  });
}

const files = walk('dist');
assert(files.length > 10, 'Expected generated share pages');
const socialMeta = /<meta\s+(?:property|name)="(?:og:|twitter:|fb:|article:)[^"]*"/i;
const isDashboard = (file) => {
  const relative = file.replace(/^dist[\\/]/, '').replace(/[\\/]index\.html$/, '').replace(/\\/g, '/');
  return /^(?:my-dashboard|admin|dashboard|add-music|add-book)(?:\/|$)/.test(relative);
};

for (const file of files) {
  const html = readFileSync(file, 'utf8');
  if (isDashboard(file)) {
    assert.doesNotMatch(html, socialMeta, `${file}: dashboard must not contain social metadata`);
    continue;
  }
  for (const [attr, key] of [
    ['name', 'description'], ['property', 'og:title'], ['property', 'og:description'], ['property', 'og:type'],
    ['property', 'og:url'], ['property', 'og:site_name'], ['property', 'og:locale'], ['property', 'og:image'],
    ['property', 'og:image:secure_url'], ['property', 'og:image:alt'], ['name', 'twitter:card'],
    ['name', 'twitter:title'], ['name', 'twitter:description'], ['name', 'twitter:image'], ['name', 'twitter:image:alt'],
  ]) {
    const matches = [...html.matchAll(new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]+)"\\s*/?>`, 'gi'))];
    assert.equal(matches.length, 1, `${file}: expected exactly one ${key}`);
  }
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
  const ogUrl = html.match(/<meta\s+property="og:url"\s+content="([^"]+)"/i)?.[1];
  assert(canonical && canonical === ogUrl, `${file}: canonical and OG URL differ`);
}

for (const path of ['login', 'register', 'profile', 'search', 'my-dashboard', 'add-music', 'add-book', 'blog_submission']) {
  assert.match(readFileSync(`dist/${path}/index.html`, 'utf8'), /<meta name="robots" content="noindex, nofollow"/);
}
console.log(`PASS: complete social metadata in public pages; dashboard pages excluded (${files.length} documents checked).`);
