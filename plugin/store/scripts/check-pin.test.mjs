// node --test plugin/store/scripts/check-pin.test.mjs
// Regression for the #143 review: the catalog pins the plugin folder from #145, so submit must
// use the exact #145 merge commit, not "whatever HEAD is" from git ls-remote.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pinProblems } from './check-pin.mjs';

const listing = JSON.parse(fs.readFileSync(new URL('../listing.json', import.meta.url), 'utf8'));
const MERGE = 'a'.repeat(40);
const plugin = { 'plugin.json': JSON.stringify({ name: listing.id }), '.mcp.json': JSON.stringify({ mcpServers: { [listing.mcpServerKey]: { type: 'http', url: listing.mcpUrl } } }) };
const good = { pr: { merged: true, merge_commit_sha: MERGE, base: 'main' }, onMain: true, files: plugin };

test('the exact #145 merge commit on main, with a matching plugin folder, passes', () => {
  assert.deepEqual(pinProblems(MERGE, good, listing), []);
});

test('any other commit fails, even a later one on main (no "git ls-remote HEAD")', () => {
  const later = 'b'.repeat(40);
  assert.match(pinProblems(later, good, listing).join('\n'), /not the merge commit of #145/);
});

test('nothing passes until #145 is merged', () => {
  const open = { ...good, pr: { merged: false, merge_commit_sha: null, base: 'main' } };
  assert.match(pinProblems(MERGE, open, listing).join('\n'), /not merged yet/);
});

test('with no SHA supplied, an unmerged #145 is reported as not merged', () => {
  const open = { ...good, pr: { merged: false, merge_commit_sha: null, base: 'main' } };
  for (const missing of [null, undefined]) {
    const problems = pinProblems(missing, open, listing);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /not merged yet/);
  }
});

test('short, uppercase or branch-name pins fail', () => {
  for (const bad of [MERGE.slice(0, 7), MERGE.toUpperCase(), 'main', '', undefined]) {
    assert.match(pinProblems(bad, good, listing).join('\n'), /not a full 40-character/);
  }
});

test('a commit that is not on main fails', () => {
  assert.match(pinProblems(MERGE, { ...good, onMain: false }, listing).join('\n'), /not on main/);
});

test('the plugin folder at the pin must match the listing', () => {
  assert.match(pinProblems(MERGE, { ...good, files: {} }, listing).join('\n'), /plugin.json is missing/);
  const renamed = { ...plugin, 'plugin.json': JSON.stringify({ name: 'other' }) };
  assert.match(pinProblems(MERGE, { ...good, files: renamed }, listing).join('\n'), /plugin.json name/);
  const wrongUrl = { ...plugin, '.mcp.json': JSON.stringify({ mcpServers: { [listing.mcpServerKey]: { type: 'http', url: 'https://example.com/mcp' } } }) };
  assert.match(pinProblems(MERGE, { ...good, files: wrongUrl }, listing).join('\n'), /\.mcp\.json/);
  const withHeaders = { ...plugin, '.mcp.json': JSON.stringify({ mcpServers: { [listing.mcpServerKey]: { type: 'http', url: listing.mcpUrl, headers: { a: 'b' } } } }) };
  assert.match(pinProblems(MERGE, { ...good, files: withHeaders }, listing).join('\n'), /no headers/);
});

test('the catalog entry draft does not suggest pinning HEAD', () => {
  const entry = JSON.parse(fs.readFileSync(new URL('../grok/marketplace-entry.json', import.meta.url), 'utf8'));
  assert.doesNotMatch(entry.source.sha, /ls-remote|HEAD/);
  // The entry pins the exact #145 merge commit; the forms tell submitters to confirm it with check-pin.mjs.
  assert.match(entry.source.sha, /^[0-9a-f]{40}$/);
  assert.equal(entry.source.sha, '5d4af30231eaf5240ee50b91c721e985be0603ab');
  for (const f of ['../forms/grok-marketplace-pr.md', '../scripts/build-forms.mjs']) {
    const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /ls-remote/, f);
    assert.match(text, /check-pin\.mjs/, f);
  }
});
