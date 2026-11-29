import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CONNECTOR_LOG_DAYS, CONNECTOR_LOG_FIELDS } from '../src/connector-log.mjs';

const page = name => readFileSync(new URL(`../src/pages/${name}`, import.meta.url), 'utf8');
const company = new RegExp(['Bit' + 'Prairie', 'Ky' + 'le Dou' + 'glas'].join('|'), 'i');

test('privacy, terms and support name the volunteer operator and no company or full name', () => {
  for (const name of ['privacy.astro', 'terms.astro', 'support.astro']) {
    const source = page(name);
    assert.match(source, /volunteer project by hi-kd/, name);
    assert.doesNotMatch(source, company, name);
  }
});

test('privacy describes what the learning connector receives, keeps and never does', () => {
  const source = page('privacy.astro');
  for (const phrase of ['Real-time intelligence and the learning connector', 'What it receives', 'What it keeps', 'What it never does', 'Nothing a caller types is copied into the log', 'no question text', '300 requests a minute']) {
    assert.ok(source.includes(phrase), phrase);
  }
  assert.doesNotMatch(source, /\b(AI|SI)\b/);
});

test('terms cover the connector and the contact uses the private mailbox', () => {
  const source = page('terms.astro');
  assert.ok(source.includes('Using the learning connector'));
  assert.ok(source.includes('privacyEmail'));
  assert.ok(source.includes('real-time intelligence assistant'));
  assert.ok(source.includes('Its request log holds only fixed labels, never the words you send.'));
  assert.doesNotMatch(source, /\b(AI|SI)\b/);
});

test('the support page is in the sitemap and the GitHub mirror, and says there is no promised reply time', () => {
  assert.ok(page('sitemap.xml.ts').includes("'/support/'"));
  assert.match(readFileSync(new URL('../scripts/publish-github.mjs', import.meta.url), 'utf8'), /'support'/);
  assert.match(page('support.astro'), /no promised response time/);
});

// Regression for the #144 review: the page promised less logging than #145's code did. The page
// now renders its list from src/connector-log.mjs, and this checks that list against the code.
const mcpHttp = new URL('../../mcp/src/http.mjs', import.meta.url);
const loggedFields = source => {
  const m = source.match(/LOG_FIELDS\s*=\s*Object\.freeze\(\[([^\]]*)\]\)/);
  return m ? [...m[1].matchAll(/'([a-z]+)'/g)].map(x => x[1]) : null;
};

test('the privacy page renders the connector log fields from one list', () => {
  const source = page('privacy.astro');
  assert.match(source, /CONNECTOR_LOG_FIELDS\.map/);
  assert.match(source, /CONNECTOR_LOG_DAYS/);
  assert.ok(CONNECTOR_LOG_DAYS <= 7);
  assert.deepEqual(CONNECTOR_LOG_FIELDS.map(f => f.field), ['evt', 'path', 'method', 'rpc', 'tool', 'status', 'ms', 'reason', 'err']);
  for (const { text } of CONNECTOR_LOG_FIELDS) assert.doesNotMatch(text, /\b(AI|SI)\b/);
  // The old promise named only five things; it must not come back as a hand-written list.
  assert.doesNotMatch(source, /the time, the kind of request, the tool name, the result code and how long it took/);
});

test('the privacy page names exactly the fields the connector logs', { skip: !existsSync(mcpHttp) && 'mcp/ is not on this branch yet (#145)' }, () => {
  const fields = loggedFields(readFileSync(mcpHttp, 'utf8'));
  assert.ok(fields, 'mcp/src/http.mjs exports LOG_FIELDS = Object.freeze([...])');
  assert.deepEqual(CONNECTOR_LOG_FIELDS.map(f => f.field), fields);
});

test('the field check reads the fixed-label list in #145 (7aade18)', () => {
  const sample = "export const LOG_FIELDS = Object.freeze(['evt', 'path', 'method', 'rpc', 'tool', 'status', 'ms', 'reason', 'err']);";
  assert.deepEqual(loggedFields(sample), CONNECTOR_LOG_FIELDS.map(f => f.field));
  assert.equal(loggedFields("const entry = { path: url.pathname.slice(0, 40) };"), null);
});
