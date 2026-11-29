// The Worker's HTTP policy: methods, Origin/CORS, size, UTF-8, rate limit, headers and logs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, DEFAULT_ORIGINS, LOG_FIELDS } from '../src/http.mjs';
import { TOOL_NAMES } from '../src/server.mjs';
import { index } from './helpers.mjs';

/** @type {Record<string, unknown>[]} */
const logs = [];
const handle = createHandler(index, { log: l => logs.push(l) });
const URL_ = 'https://mcp.cubesatclass.org/mcp';
const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
const post = (/** @type {any} */ body, /** @type {Record<string,string>} */ headers = {}, env = {}) => handle(new Request(URL_, {
  method: 'POST', body: /** @type {any} */ (typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body)),
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
}), env);

test('initialize and tools/list work over stateless JSON', async () => {
  const r = await post(init);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.result.serverInfo.name, 'cubesat-class');
  assert.equal(r.headers.get('mcp-session-id'), null, 'stateless: no session');
  const t = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { 'mcp-protocol-version': '2025-06-18' });
  assert.equal((await t.json()).result.tools.length, 12);
});

test('clients that only accept application/json still work', async () => {
  const r = await post(init, { accept: 'application/json' });
  assert.equal(r.status, 200);
});

test('GET, DELETE and PUT on /mcp are refused; / describes the server; other paths 404', async () => {
  for (const method of ['GET', 'DELETE', 'PUT']) assert.equal((await handle(new Request(URL_, { method }))).status, 405, method);
  const info = await handle(new Request('https://mcp.cubesatclass.org/'));
  const j = await info.json();
  assert.equal(j.readOnly, true);
  assert.equal(j.privacy, 'https://cubesatclass.org/privacy/');
  assert.equal((await handle(new Request('https://mcp.cubesatclass.org/healthz'))).status, 200);
  assert.equal((await handle(new Request('https://mcp.cubesatclass.org/admin'))).status, 404);
});

test('Origin policy: no Origin or an allowed one passes; others get 403 with no CORS grant', async () => {
  assert.equal((await post(init)).status, 200);
  const ok = await post(init, { origin: 'https://claude.ai' });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://claude.ai');
  assert.equal(ok.headers.get('access-control-allow-credentials'), null);
  const bad = await post(init, { origin: 'https://evil.example' });
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get('access-control-allow-origin'), null);
  const pre = await handle(new Request(URL_, { method: 'OPTIONS', headers: { origin: 'http://localhost:6274', 'access-control-request-method': 'POST' } }));
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers') ?? '', /mcp-protocol-version/);
  const preBad = await handle(new Request(URL_, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }));
  assert.equal(preBad.status, 403);
  const custom = await post(init, { origin: 'https://school.example' }, { ALLOWED_ORIGINS: 'https://school.example' });
  assert.equal(custom.status, 200);
  assert.ok(DEFAULT_ORIGINS.every(o => /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1):/.test(o)));
});

test('size, type, UTF-8, JSON and batch limits', async () => {
  assert.equal((await post(init, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post('x'.repeat(17 * 1024))).status, 413);
  // Streamed with no Content-Length: still capped while reading.
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < 40; i++) c.enqueue(new Uint8Array(1024).fill(32)); c.close(); } });
  const r = await handle(new Request(URL_, /** @type {any} */ ({ method: 'POST', body: stream, headers: { 'content-type': 'application/json' }, duplex: 'half' })));
  assert.equal(r.status, 413);
  assert.equal((await post(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]))).status, 400);
  assert.equal((await post('{not json')).status, 400);
  assert.equal((await post(Array(6).fill(init))).status, 400);
  assert.equal((await post([])).status, 400);
});

test('rate limit: 429 with Retry-After once the per-address budget is spent', async () => {
  /** @type {string[]} */
  const keys = [];
  let n = 0;
  const env = { MCP_LIMIT: { limit: async (/** @type {{key: string}} */ { key }) => { keys.push(key); return { success: ++n <= 2 }; } } };
  assert.equal((await post(init, { 'cf-connecting-ip': '203.0.113.7' }, env)).status, 200);
  assert.equal((await post(init, { 'cf-connecting-ip': '203.0.113.7' }, env)).status, 200);
  const r = await post(init, { 'cf-connecting-ip': '203.0.113.7' }, env);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
  assert.deepEqual(new Set(keys), new Set(['v4:203.0.113.7']));
});

/** A fake Workers rate limit binding that allows `max` calls per key. */
function fakeLimit(max = 2) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  return { counts, env: { MCP_LIMIT: { limit: async (/** @type {{key: string}} */ { key }) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { success: /** @type {number} */ (counts.get(key)) <= max };
  } } } };
}
const from = (/** @type {string} */ ip, /** @type {any} */ env) => post(init, { 'cf-connecting-ip': ip }, env);

test('rate limit: rotating IPv6 addresses inside one /64 share a budget and hit 429', async () => {
  const { env, counts } = fakeLimit(2);
  assert.equal((await from('2001:db8:1:2::1', env)).status, 200);
  assert.equal((await from('2001:db8:1:2:ffff:abcd:1234:5678', env)).status, 200);
  const r = await from('2001:0DB8:0001:0002:0:0:0:99', env);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
  assert.deepEqual([...counts.keys()], ['v6:2001:db8:1:2::/64']);
});

test('rate limit: different /64s are counted separately', async () => {
  const { env, counts } = fakeLimit(1);
  for (const ip of ['2001:db8:1:2::1', '2001:db8:1:3::1', '2001:db8:2:2::1', '2a09:bac5:6216:3ae6::5de:2d']) {
    assert.equal((await from(ip, env)).status, 200, ip);
  }
  assert.equal(counts.size, 4);
  assert.equal((await from('2001:db8:1:3::ffff', env)).status, 429);
});

test('rate limit: IPv4 counts per full address, unchanged', async () => {
  const { env, counts } = fakeLimit(1);
  assert.equal((await from('203.0.113.7', env)).status, 200);
  assert.equal((await from('203.0.113.8', env)).status, 200, 'a neighbour on the same /24 has its own budget');
  assert.equal((await from('203.0.113.7', env)).status, 429);
  assert.deepEqual([...counts.keys()], ['v4:203.0.113.7', 'v4:203.0.113.8']);
});

test('rate limit: IPv4-mapped IPv6 is normalized to the IPv4 address', async () => {
  const { env, counts } = fakeLimit(2);
  assert.equal((await from('198.51.100.9', env)).status, 200);
  assert.equal((await from('::ffff:198.51.100.9', env)).status, 200);
  assert.equal((await from('::FFFF:c633:6409', env)).status, 429, 'hex form of the same address');
  assert.deepEqual([...counts.keys()], ['v4:198.51.100.9']);
});

test('rate limit: missing or malformed addresses share one fallback budget', async () => {
  const { env, counts } = fakeLimit(10);
  for (const ip of ['', 'not-an-ip', '1.2.3', '256.1.1.1', '2001:db8::1::2', '2001:db8:1:2:3:4:5:6:7', 'x'.repeat(100)]) await from(ip, env);
  await post(init, {}, env);
  assert.deepEqual([...counts.keys()], ['unknown']);
});

test('rate limit: nothing about the caller address is logged', async () => {
  const { env } = fakeLimit(1);
  logs.length = 0;
  for (const ip of ['2001:db8:77:88::1', '2001:db8:77:88::2', '::ffff:192.0.2.55', '192.0.2.55']) await from(ip, env);
  const all = JSON.stringify(logs);
  assert.equal(logs.length, 4);
  assert.deepEqual(logs.map(l => l.reason), [undefined, 'rate', undefined, 'rate']);
  for (const bit of ['2001', 'db8', ':77', '192.0.2', '/64', 'v4:', 'v6:', 'unknown']) assert.ok(!all.includes(bit), `log leaked ${bit}: ${all}`);
});

test('security headers on every response', async () => {
  for (const r of [await post(init), await handle(new Request(URL_)), await handle(new Request('https://mcp.cubesatclass.org/'))]) {
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-security-policy') ?? '', /default-src 'none'/);
  }
});

test('logs hold no IP address, user agent, query text or arguments', async () => {
  logs.length = 0;
  await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search_docs', arguments: { query: 'secret-query-text kid@example.com' } } },
    { 'cf-connecting-ip': '198.51.100.23', 'user-agent': 'UniqueAgent/9', origin: 'https://claude.ai' });
  const all = JSON.stringify(logs);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].tool, 'search_docs');
  for (const leak of ['198.51.100.23', 'UniqueAgent', 'secret-query-text', 'kid@example.com', 'claude.ai']) assert.ok(!all.includes(leak), leak);
});

test('logs map caller-supplied path, method, rpc and tool text to fixed labels', async () => {
  logs.length = 0;
  const canary = 'CANARY-kid@example.com-555-123-4567';
  const hostile = (/** @type {string} */ path, /** @type {string} */ method, /** @type {any} */ body) => handle(new Request(`https://mcp.cubesatclass.org${path}`, {
    method, body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(body),
    headers: { 'content-type': 'application/json', accept: 'application/json' },
  }), {});
  await hostile(`/mcp/${canary}`, 'POST', init);
  await hostile(`/${encodeURIComponent('<script>' + canary)}`, 'GET', null);
  await hostile('/mcp', `X${canary.replace(/[^A-Za-z0-9-]/g, '')}`, init);
  await hostile('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: `tools/list\n${canary}`, params: {} });
  await hostile('/mcp', 'POST', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: `search_docs ${canary}`, arguments: {} } });
  await hostile('/mcp', 'POST', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: { toString: canary }, arguments: {} } });
  await hostile('/mcp', 'POST', { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_page', arguments: { path: canary } } });
  const all = JSON.stringify(logs);
  assert.equal(logs.length, 7);
  for (const bit of ['CANARY', 'kid@example.com', '555-123-4567', 'script', 'XCANARY']) assert.ok(!all.includes(bit), `log leaked ${bit}: ${all}`);
  const paths = ['/', '/healthz', '/mcp', 'unknown_path'];
  const methods = ['GET', 'HEAD', 'POST', 'OPTIONS', 'PUT', 'PATCH', 'DELETE', 'unknown_method'];
  for (const l of logs) {
    for (const k of Object.keys(l)) assert.ok(LOG_FIELDS.includes(k), `unexpected log field ${k}`);
    assert.ok(paths.includes(String(l.path)), String(l.path));
    assert.ok(methods.includes(String(l.method)), String(l.method));
    if (l.tool !== undefined) assert.ok([...TOOL_NAMES, 'unknown_tool'].includes(String(l.tool)), String(l.tool));
    if (l.rpc !== undefined) assert.match(String(l.rpc), /^(response|unknown_rpc|[a-z]+(\/[a-zA-Z_]+)*)$/);
  }
  assert.deepEqual(logs.map(l => l.path), ['unknown_path', 'unknown_path', '/mcp', '/mcp', '/mcp', '/mcp', '/mcp']);
  assert.equal(logs[2].method, 'unknown_method');
  assert.equal(logs[3].rpc, 'unknown_rpc');
  assert.equal(logs[4].tool, 'unknown_tool');
  assert.equal(logs[5].tool, 'unknown_tool');
  assert.equal(logs[6].tool, 'get_page');
});

test('a broken request never leaks a stack trace', async () => {
  const r = await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_page', arguments: { path: 42 } } });
  const body = await r.text();
  assert.doesNotMatch(body, /at .*\.mjs:\d+/);
});
