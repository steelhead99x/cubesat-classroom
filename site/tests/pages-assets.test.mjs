import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('committed Pages HTML references assets present in the mirror', () => {
  const docs = new URL('../../docs/', import.meta.url);
  for (const page of readdirSync(docs, { recursive: true })) {
    if (!page.endsWith('.html')) continue;
    const html = readFileSync(new URL(page, docs), 'utf8');
    for (const [, asset] of html.matchAll(/(?:href|src)="[^"]*?\/(_astro\/[^"?#]+)(?:[?#][^"]*)?"/g)) {
      assert.ok(existsSync(new URL(asset, docs)), `${page} references missing ${asset}`);
    }
  }
});
