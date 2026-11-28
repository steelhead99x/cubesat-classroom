// Streamable HTTP front door for the Worker: method and path checks, Origin/CORS policy,
// per-address rate limit, body size and UTF-8 checks, then a fresh stateless MCP server per
// request. Logs carry no IP address, user agent, query text or request body.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { MAX_BODY_BYTES } from './safety.mjs';
import { rateKey } from './ratekey.mjs';
import { SERVER_NAME, SERVER_TITLE, SERVER_VERSION, TOOL_NAMES, createServer } from './server.mjs';

export const MCP_PATH = '/mcp';
/** Browser origins allowed to call the endpoint. Requests with no Origin (desktop, CLI and
 * server-side clients) are allowed; any other browser origin is refused. */
export const DEFAULT_ORIGINS = [
  'https://cubesatclass.org',
  'https://claude.ai',
  'https://chatgpt.com',
  'https://grok.com',
  'https://cursor.com',
  'http://localhost:6274', // MCP Inspector
  'http://127.0.0.1:6274',
];
const MAX_BATCH = 5;

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'x-robots-tag': 'noindex',
  'cross-origin-resource-policy': 'cross-origin',
};

/**
 * @typedef {{ limit: (o: { key: string }) => Promise<{ success: boolean }> }} RateLimit
 * @typedef {{ MCP_LIMIT?: RateLimit, ALLOWED_ORIGINS?: string }} Env
 * @typedef {{ log?: (line: Record<string, unknown>) => void }} Options
 */

// Request logs hold only fixed labels from these allowlists, never caller-supplied text.
// Fields: evt, path, method, rpc, tool, status, ms, and reason or err. No IP address, user agent,
// origin, headers, query text, arguments or ids.
const LOG_PATHS = ['/', '/healthz', MCP_PATH];
const LOG_METHODS = ['GET', 'HEAD', 'POST', 'OPTIONS', 'PUT', 'PATCH', 'DELETE'];
const LOG_RPC = ['initialize', 'ping', 'tools/list', 'tools/call', 'resources/list', 'resources/read',
  'resources/templates/list', 'prompts/list', 'prompts/get', 'completion/complete', 'logging/setLevel',
  'notifications/initialized', 'notifications/cancelled', 'notifications/progress', 'notifications/roots/list_changed'];
const LOG_ERRORS = ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'InputError', 'ZodError', 'McpError'];
/** @param {readonly string[]} list @param {unknown} value @param {string} fallback */
export const logLabel = (list, value, fallback) => (typeof value === 'string' && list.includes(value) ? value : fallback);
export const LOG_FIELDS = Object.freeze(['evt', 'path', 'method', 'rpc', 'tool', 'status', 'ms', 'reason', 'err']);
/** @param {unknown} e */
const errLabel = e => logLabel(LOG_ERRORS, e instanceof Error ? e.name : undefined, 'error');

/**
 * @param {any} index
 * @param {Options} [opts]
 */
export function createHandler(index, opts = {}) {
  const log = opts.log ?? (line => console.log(JSON.stringify(line)));
  /** @param {Request} request @param {Env} env */
  return async function handle(request, env = {}) {
    const started = Date.now();
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    const allowed = allowedOrigins(env);
    const originOk = !origin || allowed.includes(origin);
    /** @type {Record<string, unknown>} */
    const entry = { evt: 'mcp', path: logLabel(LOG_PATHS, url.pathname, 'unknown_path'), method: logLabel(LOG_METHODS, request.method, 'unknown_method') };
    const done = (/** @type {Response} */ res, /** @type {Record<string, unknown>} */ extra = {}) => {
      log({ ...entry, ...extra, status: res.status, ms: Date.now() - started });
      return withHeaders(res, originOk ? origin : null);
    };

    if (url.pathname === '/' || url.pathname === '/healthz') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return done(text('Use GET.', 405, { allow: 'GET, HEAD' }));
      if (url.pathname === '/healthz') return done(text('ok'));
      return done(json({
        name: SERVER_NAME, title: SERVER_TITLE, version: SERVER_VERSION,
        endpoint: `${/^(localhost|127\.0\.0\.1)$/.test(url.hostname) ? url.origin : `https://${url.host}`}${MCP_PATH}`, transport: 'streamable-http', auth: 'none', readOnly: true,
        about: 'Read-only lessons, quests, glossary, games and parts lists from cubesatclass.org for real-time intelligence assistants.',
        docs: 'https://github.com/steelhead99x/cubesat-classroom/tree/main/mcp',
        privacy: 'https://cubesatclass.org/privacy/', terms: 'https://cubesatclass.org/terms/', support: 'https://cubesatclass.org/support/',
        indexBuiltAt: index.builtAt,
      }));
    }
    if (url.pathname !== MCP_PATH) return done(text('Not found. The MCP endpoint is /mcp.', 404));
    if (!originOk) return done(rpcError(403, -32000, 'This browser origin is not allowed.'), { reason: 'origin' });

    if (request.method === 'OPTIONS') {
      return done(new Response(null, { status: 204, headers: {
        'access-control-allow-methods': 'POST, GET, OPTIONS',
        'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
        'access-control-max-age': '600',
      } }));
    }
    // Stateless server: no server-sent event stream to resume and no session to delete.
    if (request.method !== 'POST') return done(rpcError(405, -32000, 'Method not allowed. Send JSON-RPC with POST.', { allow: 'POST, OPTIONS' }));

    if (env.MCP_LIMIT) {
      // IPv6 callers count per /64, IPv4 per address (see ratekey.mjs). The key is never logged.
      const { success } = await env.MCP_LIMIT.limit({ key: rateKey(request.headers.get('cf-connecting-ip')) });
      if (!success) return done(rpcError(429, -32000, 'Too many requests. Wait a minute and try again.', { 'retry-after': '60' }), { reason: 'rate' });
    }

    const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') return done(rpcError(415, -32700, 'Send Content-Type: application/json.'), { reason: 'type' });
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (declared > MAX_BODY_BYTES) return done(rpcError(413, -32600, `Request too large. The limit is ${MAX_BODY_BYTES} bytes.`), { reason: 'size' });

    const raw = await readCapped(request, MAX_BODY_BYTES);
    if (raw === null) return done(rpcError(413, -32600, `Request too large. The limit is ${MAX_BODY_BYTES} bytes.`), { reason: 'size' });
    let body;
    try { body = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch {
      return done(rpcError(400, -32700, 'Request body is not valid UTF-8.'), { reason: 'utf8' });
    }
    let message;
    try { message = JSON.parse(body); } catch { return done(rpcError(400, -32700, 'Request body is not valid JSON.'), { reason: 'json' }); }
    const messages = Array.isArray(message) ? message : [message];
    if (!messages.length || messages.length > MAX_BATCH) return done(rpcError(400, -32600, `Send 1 to ${MAX_BATCH} messages per request.`), { reason: 'batch' });
    // Only allowlisted labels for the JSON-RPC method and tool name are logged, never arguments.
    const first = messages[0] ?? {};
    entry.rpc = first.method === undefined ? 'response' : logLabel(LOG_RPC, first.method, 'unknown_rpc');
    if (entry.rpc === 'tools/call') entry.tool = logLabel(TOOL_NAMES, first.params?.name, 'unknown_tool');

    /** @type {Record<string, unknown>} */
    const fail = {};
    const server = createServer(index, { onToolError: e => { fail.err = errLabel(e); } });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    try {
      await server.connect(transport);
      // Some clients send only one of the two Accept types; this server always answers JSON.
      const headers = new Headers(request.headers);
      headers.set('accept', 'application/json, text/event-stream');
      const res = await transport.handleRequest(new Request(request.url, { method: 'POST', headers, body }), { parsedBody: message });
      return done(res, fail);
    } catch (e) {
      return done(rpcError(500, -32603, 'Internal error.'), { err: errLabel(e) });
    } finally {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    }
  };
}

/** @param {Env} env */
function allowedOrigins(env) {
  return env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
}

/** Reads at most `limit` bytes; returns null if the body is bigger. */
async function readCapped(/** @type {Request} */ request, /** @type {number} */ limit) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

function withHeaders(/** @type {Response} */ res, /** @type {string|null} */ origin) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  headers.append('vary', 'Origin');
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-expose-headers', 'mcp-protocol-version, mcp-session-id');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
function text(/** @type {string} */ body, status = 200, /** @type {Record<string,string>} */ headers = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...headers } });
}
function json(/** @type {unknown} */ body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
function rpcError(/** @type {number} */ status, /** @type {number} */ code, /** @type {string} */ message, /** @type {Record<string,string>} */ headers = {}) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code, message }, id: null }), { status, headers: { 'content-type': 'application/json', ...headers } });
}
