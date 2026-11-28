// Cloudflare Worker entry: the remote CubeSat Classroom MCP endpoint (Streamable HTTP at /mcp).
// The index is bundled at build time; the Worker has no secrets and makes no outbound fetches.
import index from '../generated/index.json' with { type: 'json' };
import { createHandler } from './http.mjs';

const handle = createHandler(index);

export default {
  /** @param {Request} request @param {import('./http.mjs').Env} env */
  fetch(request, env) { return handle(request, env); },
};
