import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  for (const phrase of ['Real-time intelligence and the learning connector', 'What it receives', 'What it keeps', 'What it never does', 'does not record the question text']) {
    assert.ok(source.includes(phrase), phrase);
  }
  assert.doesNotMatch(source, /\bAI\b/);
});

test('terms cover the connector and the contact uses the private mailbox', () => {
  const source = page('terms.astro');
  assert.ok(source.includes('Using the learning connector'));
  assert.ok(source.includes('privacyEmail'));
});

test('the support page is in the sitemap and the GitHub mirror, and says there is no promised reply time', () => {
  assert.ok(page('sitemap.xml.ts').includes("'/support/'"));
  assert.match(readFileSync(new URL('../scripts/publish-github.mjs', import.meta.url), 'utf8'), /'support'/);
  assert.match(page('support.astro'), /no promised response time/);
});
