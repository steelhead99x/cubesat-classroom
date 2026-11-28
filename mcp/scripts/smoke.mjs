// Exercise every tool, resource and prompt against a running endpoint.
//   node scripts/smoke.mjs http://127.0.0.1:8787/mcp     (wrangler dev)
//   node scripts/smoke.mjs https://mcp.cubesatclass.org/mcp   (after an approved deploy)
//   node scripts/smoke.mjs stdio                          (the local command)
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { exerciseAll } from './exercise.mjs';

const target = process.argv[2] ?? 'http://127.0.0.1:8787/mcp';
const client = new Client({ name: 'cubesat-smoke', version: '1.0.0' });
const transport = target === 'stdio'
  ? new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../src/stdio.mjs', import.meta.url))], stderr: 'ignore' })
  : new StreamableHTTPClientTransport(new URL(target));
await client.connect(transport);
const info = client.getServerVersion();
const report = await exerciseAll(client);
await client.close();
console.log(`${target}: ${info?.name} ${info?.version}`);
for (const r of report) console.log(`  ok  ${r.kind.padEnd(10)} ${r.name}`);
console.log(`${report.length} checks passed`);
