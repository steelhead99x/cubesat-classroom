// One place to open a MoQ session to the games relay (cdn.moq.pro).
//
// @moq/net races WebTransport (QUIC over UDP) against a WebSocket fallback. On a network
// that blocks UDP, Chrome still makes the WebTransport attempt and prints its own
// "Failed to establish a connection to https://cdn.moq.pro/…" line before the WebSocket
// wins. Page code cannot catch that line: the browser writes it.
//
// So when WebSocket wins the race, remember it for a day and skip the WebTransport attempt
// on the next connects from this browser. After a day, try QUIC again in case the network
// changed. Where QUIC works (most home and school networks), nothing changes.
import * as Moq from '@moq/net';

const KEY = 'moq:websocket-until';
const DAY_MS = 24 * 60 * 60 * 1000;
const CONNECT_TIMEOUT_MS = 6_000;

function skipUntil(): number {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
}

function remember(transport: string, tried: boolean) {
  try {
    if (transport === 'webtransport') localStorage.removeItem(KEY);
    else if (tried) localStorage.setItem(KEY, String(Date.now() + DAY_MS));
  } catch { /* private mode */ }
}

type Global = { WebTransport?: unknown };

export async function connectRelay(
  props: Moq.Connection.ConnectProps,
  connect: (p: Moq.Connection.ConnectProps) => Promise<Moq.Connection.Established> = Moq.Connection.connect,
): Promise<Moq.Connection.Established> {
  const signal = props.signal;
  signal?.throwIfAborted();
  const attempt = new AbortController();
  const cancel = () => attempt.abort(signal?.reason);
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => {
    attempt.abort(new DOMException('The relay connection timed out.', 'TimeoutError'));
  }, CONNECT_TIMEOUT_MS);

  try {
    const g = globalThis as Global;
    const native = g.WebTransport;
    const skip = native !== undefined && Date.now() < skipUntil();
    // The library checks for WebTransport before its first await. Limit the override to that call.
    if (skip) g.WebTransport = undefined;
    let pending: Promise<Moq.Connection.Established>;
    try {
      pending = connect({ ...props, signal: attempt.signal });
    } finally {
      if (skip) g.WebTransport = native;
    }
    const connection = await pending;
    remember(connection.transport, native !== undefined && !skip);
    return connection;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

/** Return a monotonic deadline so connecting consumes part of the token lifetime. */
export function renewalDeadline(token: { expires: number; now?: number }): number {
  const issuedAt = token.now ?? Date.now();
  const lifetime = token.expires * 1000 - issuedAt;
  return performance.now() + Math.max(30_000, lifetime - 30_000);
}
