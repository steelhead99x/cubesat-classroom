import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { repo } from '../src/hubs.mjs';

test('committed Pages HTML references assets at their published URLs', () => {
  const docs = new URL('../../docs/', import.meta.url);
  const cnameFile = new URL('CNAME', docs);
  const cname = existsSync(cnameFile) ? readFileSync(cnameFile, 'utf8').trim() : '';
  const [, owner, name] = new URL(repo).pathname.split('/');
  const site = new URL(cname ? `https://${cname}/` : `https://${owner}.github.io/${name}/`);
  for (const page of readdirSync(docs, { recursive: true })) {
    if (!page.endsWith('.html')) continue;
    const pageUrl = new URL(page.replace(/index\.html$/, ''), site);
    const html = readFileSync(new URL(page, docs), 'utf8');
    for (const [, href] of html.matchAll(/(?:href|src)="([^"]*?\b_astro\/[^"]+)"/g)) {
      const asset = new URL(href, pageUrl);
      assert.ok(asset.origin === site.origin && asset.pathname.startsWith(site.pathname + '_astro/'),
        `${page} references ${href} outside the Pages asset directory`);
      const path = asset.pathname.slice(site.pathname.length);
      assert.ok(existsSync(new URL(path, docs)), `${page} references missing ${path}`);
    }
  }
});
