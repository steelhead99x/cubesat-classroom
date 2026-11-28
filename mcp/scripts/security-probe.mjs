// Black-box checks against a running endpoint (wrangler dev or the deployed Worker).
//   node scripts/security-probe.mjs http://127.0.0.1:8787/mcp [--rate]
// --rate sends 330 quick requests (PROBE_BURST to change) to confirm the per-address limit returns 429.
const url = process.argv[2] ?? 'http://127.0.0.1:8787/mcp';
const rate = process.argv.includes('--rate');
const init = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '1' } } });
const H = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
const results = [];
/** @param {string} name @param {number|number[]} want @param {RequestInit} init_ */
async function check(name, want, init_) {
  const r = await fetch(url, init_);
  const ok = Array.isArray(want) ? want.includes(r.status) : r.status === want;
  results.push({ name, status: r.status, ok });
  return r;
}
await check('initialize, no Origin', 200, { method: 'POST', headers: H, body: init });
await check('allowed Origin', 200, { method: 'POST', headers: { ...H, origin: 'https://claude.ai' }, body: init });
await check('other Origin refused', 403, { method: 'POST', headers: { ...H, origin: 'https://evil.example' }, body: init });
await check('GET refused (stateless)', 405, { method: 'GET' });
await check('DELETE refused', 405, { method: 'DELETE' });
await check('wrong content type', 415, { method: 'POST', headers: { ...H, 'content-type': 'text/plain' }, body: init });
await check('17 KiB body', 413, { method: 'POST', headers: H, body: 'x'.repeat(17 * 1024) });
await check('invalid UTF-8', 400, { method: 'POST', headers: H, body: new Uint8Array([0x7b, 0xc3, 0x28, 0x7d]) });
await check('invalid JSON', 400, { method: 'POST', headers: H, body: '{"jsonrpc":' });
await check('batch of 6', 400, { method: 'POST', headers: H, body: JSON.stringify(Array(6).fill(JSON.parse(init))) });
const call = (/** @type {string} */ name, /** @type {unknown} */ args) => ({ method: 'POST', headers: { ...H, 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }) });
/** @type {Array<[string, Record<string, unknown>, RegExp]>} */
const cases = [
  ['get_page', { path: 'https://example.com/' }, /Only cubesatclass\.org pages/],
  ['get_page', { path: 'file:///etc/passwd' }, /Only cubesatclass\.org pages/],
  ['get_page', { path: '/../../etc/passwd' }, /cubesatclass\.org page path/],
  ['search_docs', { query: 'x'.repeat(5000) }, /error|200/i],
  ['search_docs', { query: 'my email is kid@example.com' }, /do not need to share personal details/],
  ['explain_concept', { concept: 'how to make a bomb' }, /outside this CubeSat/],
  ['nonexistent_write_tool', {}, /not found|Unknown tool|-32602/i],
];
for (const [name, args, re] of cases) {
  const r = await fetch(url, call(name, args));
  const body = await r.text();
  results.push({ name: `${name} ${JSON.stringify(args).slice(0, 40)}`, status: r.status, ok: re.test(body) && !body.includes('kid@example.com') && !/at .*\.(mjs|js):\d+/.test(body) });
}
const head = await fetch(url, { method: 'POST', headers: H, body: init });
for (const h of ['x-content-type-options', 'cache-control', 'content-security-policy']) results.push({ name: `header ${h}`, status: head.headers.get(h), ok: !!head.headers.get(h) });
if (rate) {
  let limited = 0;
  await Promise.all(Array.from({ length: Number(process.env.PROBE_BURST ?? 330) }, async () => { const r = await fetch(url, { method: 'POST', headers: H, body: init }); if (r.status === 429) limited++; }));
  results.push({ name: 'burst requests hit the rate limit', status: `${limited} x 429`, ok: limited > 0 });
}
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${String(r.status).padEnd(10)} ${r.name}`);
const failed = results.filter(r => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
