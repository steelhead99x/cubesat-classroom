// The site's rate-limit key (game tokens, preview password, guide network cap) follows the same
// rule as the learning connector: IPv4 per address, IPv6 per /64.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rateKey } from '../src/ratekey.mjs';
import worker from '../src/worker.mjs';

test('site/src/ratekey.mjs stays identical to mcp/src/ratekey.mjs below its header', () => {
  const site = readFileSync(new URL('../src/ratekey.mjs', import.meta.url), 'utf8');
  const mcp = readFileSync(new URL('../../mcp/src/ratekey.mjs', import.meta.url), 'utf8');
  assert.equal(site.slice(site.indexOf('// Rate-limit key')), mcp);
});

test('IPv6 addresses in one /64 share a key; IPv4 and mapped IPv4 count per address', () => {
  assert.equal(rateKey('2001:db8:1:2::1'), rateKey('2001:db8:1:2:ffff:ffff:ffff:fffe'));
  assert.notEqual(rateKey('2001:db8:1:2::1'), rateKey('2001:db8:1:3::1'));
  assert.equal(rateKey('203.0.113.9'), 'v4:203.0.113.9');
  assert.equal(rateKey('::ffff:203.0.113.9'), 'v4:203.0.113.9');
  assert.equal(rateKey(null), 'unknown');
  assert.equal(rateKey('not an address'), 'unknown');
});

test('the game token limiter is keyed per /64, so rotating IPv6 addresses does not mint more tokens', async () => {
  const keys = [];
  const GAME_TOKEN_LIMIT = { limit: async ({ key }) => { keys.push(key); return { success: keys.filter(k => k === key).length <= 2 }; } };
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const env = { MOQ_GAMES_SIGNING_KEY: JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)), MOQ_GAMES_RELAY: 'https://cdn.moq.pro', MOQ_GAMES_ROOT: 'proj/games', GAME_TOKEN_LIMIT };
  const ask = ip => worker.fetch(new Request('https://cubesatclass.org/api/games/moq-token', {
    method: 'POST', body: JSON.stringify({ game: 'catch-the-pass' }),
    headers: { origin: 'https://cubesatclass.org', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', 'cf-connecting-ip': ip },
  }), env);
  const statuses = [];
  for (const suffix of ['1', '2', 'abcd', 'ffff:1']) statuses.push((await ask(`2001:db8:9:9::${suffix}`)).status);
  assert.deepEqual(statuses, [200, 200, 429, 429]);
  assert.ok(keys.every(k => k === 'v6:2001:db8:9:9::/64'), 'the raw address is never the key');
  assert.equal((await ask('2001:db8:9:a::1')).status, 200, 'the next /64 has its own count');
});

test('preview password attempts are counted per /64 too', async () => {
  const keys = [];
  const UNLOCK_LIMIT = { limit: async ({ key }) => { keys.push(key); return { success: true }; } };
  const env = { SITE_PASSWORD: 'hunter2', PREVIEW_COOKIE_SECRET: 's'.repeat(32), UNLOCK_LIMIT };
  await worker.fetch(new Request('https://cubesatclass.org/preview-unlock', { method: 'POST', headers: { 'cf-connecting-ip': '2001:db8:5:5::7' }, body: new URLSearchParams({ password: 'bad' }) }), env);
  assert.deepEqual(keys, ['v6:2001:db8:5:5::/64']);
});
