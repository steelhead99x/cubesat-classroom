// What the learning connector (mcp/src/http.mjs) writes to its request log, in plain words.
// The privacy page renders this list, and tests/legal-pages.test.mjs checks that it names
// exactly the fields in LOG_FIELDS there, so the page can't promise more or less than the code.
// Every value is a fixed label chosen by the connector, never text a caller sent.
export const CONNECTOR_LOG_FIELDS = Object.freeze([
  { field: 'evt', text: 'that the line is a connector request' },
  { field: 'path', text: 'which part of the connector was asked for: the main address, the health check, the home page, or "unknown" for anything else' },
  { field: 'method', text: 'the kind of web request (a standard one such as GET or POST), or "unknown"' },
  { field: 'rpc', text: 'the kind of message, such as "list the tools" or "call a tool", from a fixed list of connector message types, "response", or "unknown"' },
  { field: 'tool', text: 'only when a tool is called: its name if it is one of the connector\u2019s own 12 tools, or "unknown"' },
  { field: 'status', text: 'the result code' },
  { field: 'ms', text: 'how long it took' },
  { field: 'reason', text: 'only when a request is refused, one fixed reason: a browser site that is not allowed, too many requests, the wrong content type, too large, not valid text, not valid JSON, or too many messages at once' },
  { field: 'err', text: 'only when something fails inside the connector, the type of error (a fixed name such as "TypeError")' },
]);

/** How long Cloudflare Workers Logs keeps those lines at most (7 days on paid plans, 3 on free). */
export const CONNECTOR_LOG_DAYS = 7;
