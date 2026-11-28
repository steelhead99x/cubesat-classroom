import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.mjs';

export const index = JSON.parse(readFileSync(new URL('../generated/index.json', import.meta.url), 'utf8'));

export async function memoryClient() {
  const server = createServer(index);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(b);
  return client;
}

/** @param {any} r */
export const text = r => r.content.map((/** @type {any} */ c) => c.text).join('\n');
