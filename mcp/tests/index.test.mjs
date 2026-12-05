// The build-time index: published pages only, cubesatclass.org only, nothing secret or personal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { index } from './helpers.mjs';

const raw = readFileSync(new URL('../generated/index.json', import.meta.url), 'utf8');

test('index covers the site', () => {
  assert.equal(index.origin, 'https://cubesatclass.org');
  assert.ok(index.pages.length >= 80, `pages ${index.pages.length}`);
  assert.ok(index.quests.length >= 10 && index.glossary.length >= 40 && index.games.length >= 5 && index.parts.length >= 1);
  for (const q of index.quests) for (const l of ['beginner', 'intermediate', 'professional']) assert.ok(q.levels[l].steps.length >= 2, `${q.id} ${l}`);
});

test('every page URL is on cubesatclass.org and every page is in the published build', () => {
  const dist = new URL('../../site/dist/', import.meta.url);
  for (const p of index.pages) {
    assert.ok(p.url.startsWith('https://cubesatclass.org/'), p.url);
    if (existsSync(dist)) assert.ok(existsSync(new URL('.' + p.path + 'index.html', dist)), p.path);
  }
  for (const g of index.glossary) assert.ok(index.pages.some((/** @type {any} */ p) => p.path === g.path), g.slug);
  for (const q of index.quests) assert.ok(index.pages.some((/** @type {any} */ p) => p.path === q.path), q.id);
});

test('no secrets, keys or private data in the index', () => {
  for (const re of [/sk-[A-Za-z0-9]{20,}/, /gh[pousr]_[A-Za-z0-9]{20,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[baprs]-[A-Za-z0-9-]{10,}/, /ANTHROPIC_API_KEY=|SITE_PASSWORD=|MOQ_GAMES_SIGNING_KEY=/]) {
    assert.doesNotMatch(raw, re);
  }
  // The only email address is the project's published privacy contact.
  const emails = new Set(raw.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []);
  for (const e of emails) assert.equal(e, 'hello@cubesat.club', e);
});

test('no hidden or control characters survive into the index', () => {
  assert.doesNotMatch(raw, /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/);
});

test('relative glossary links resolve from the published article', () => {
  const page = index.pages.find(p => p.path === '/wiki/915-mhz/');
  assert.ok(page.links.some(link => link.href === 'https://cubesatclass.org/wiki/lora/'));
  assert.ok(!page.links.some(link => link.href === 'https://cubesatclass.org/lora/'));
});
