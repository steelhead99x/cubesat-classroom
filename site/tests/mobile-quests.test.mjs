// The phone app carries the station lessons (the ones with no browser-only `tool`).
// Its copy in mobile/src/data/quests.json must match the lesson files here word for word.
// If this fails, run `npm run sync:quests` in mobile/ and commit the result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const dir = new URL('../src/content/quests/', import.meta.url);
const expected = readdirSync(dir).filter(f => f.endsWith('.md')).sort()
  .map(file => ({ id: file.slice(0, -3), ...parse(readFileSync(new URL(file, dir), 'utf8').split(/^---$/m)[1]) }))
  .filter(q => !q.tool)
  .sort((a, b) => a.order - b.order);
const app = JSON.parse(readFileSync(new URL('../../mobile/src/data/quests.json', import.meta.url), 'utf8'));

test('the app has every station lesson, in order, and nothing else', () => {
  assert.ok(expected.length >= 5);
  assert.deepEqual(app.map(q => q.id), expected.map(q => q.id));
});

test('each app lesson matches its source lesson exactly', () => {
  for (const [i, q] of expected.entries()) assert.deepEqual(app[i], q, q.id);
});
