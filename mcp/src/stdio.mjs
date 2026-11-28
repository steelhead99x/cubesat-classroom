#!/usr/bin/env node
// Local stdio server: the same tools, resources and prompts as the remote endpoint, served
// from the bundled index with no network access. Logs go to stderr only (stdout is the protocol).
import { readFileSync } from 'node:fs';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.mjs';

const index = JSON.parse(readFileSync(new URL('../generated/index.json', import.meta.url), 'utf8'));
const server = createServer(index, { onToolError: e => console.error(`cubesatclass-mcp: tool error (${e instanceof Error ? e.name : 'error'})`) });
await server.connect(new StdioServerTransport());
console.error(`cubesatclass-mcp: ready (${index.counts.pages} pages, index built ${index.builtAt})`);
