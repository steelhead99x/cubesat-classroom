// The same checks over real transports: the stdio command and Streamable HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { exerciseAll } from '../scripts/exercise.mjs';
import { createHandler } from '../src/http.mjs';
import { index } from './helpers.mjs';

test('stdio: every tool, resource and prompt', async () => {
  const client = new Client({ name: 'stdio-test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../src/stdio.mjs', import.meta.url))], stderr: 'pipe' }));
  const report = await exerciseAll(client);
  assert.ok(report.length >= 23);
  await client.close();
});

test('Streamable HTTP: every tool, resource and prompt through the Worker handler', async () => {
  const handle = createHandler(index, { log: () => {} });
  const server = createHttpServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await handle(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers: /** @type {any} */ (req.headers), body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body }), {});
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  const port = /** @type {any} */ (server.address()).port;
  const client = new Client({ name: 'http-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  const report = await exerciseAll(client);
  assert.ok(report.length >= 23);
  await client.close();
  server.close();
});
