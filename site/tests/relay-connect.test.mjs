// The quiet relay connect (src/games/relay-connect.ts): skip WebTransport for a day after
// WebSocket wins, so a network without UDP does not log a WebTransport failure every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectRelay, renewalDeadline } from '../src/games/relay-connect.ts';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const NativeWT = function WebTransport() {};

function fake(transport) {
  const seen = [];
  const connect = async () => { seen.push(typeof globalThis.WebTransport); return { transport }; };
  return { seen, connect };
}

test('a WebTransport win changes nothing and clears any old skip', async () => {
  store.clear(); store.set('moq:websocket-until', String(Date.now() - 1));
  globalThis.WebTransport = NativeWT;
  const f = fake('webtransport');
  await connectRelay({ url: new URL('https://cdn.moq.pro/x') }, f.connect);
  assert.deepEqual(f.seen, ['function']);
  assert.equal(store.has('moq:websocket-until'), false);
});

test('after WebSocket wins, the next connect skips WebTransport, then restores it', async () => {
  store.clear();
  globalThis.WebTransport = NativeWT;
  const first = fake('websocket');
  await connectRelay({ url: new URL('https://cdn.moq.pro/x') }, first.connect);
  assert.deepEqual(first.seen, ['function']);
  const until = Number(store.get('moq:websocket-until'));
  assert.ok(until > Date.now() + 23 * 3600e3 && until <= Date.now() + 24 * 3600e3);
  const second = fake('websocket');
  await connectRelay({ url: new URL('https://cdn.moq.pro/x') }, second.connect);
  assert.deepEqual(second.seen, ['undefined']);
  assert.equal(globalThis.WebTransport, NativeWT);
  assert.equal(Number(store.get('moq:websocket-until')), until, 'a skipped attempt does not extend the skip');
});

test('the skip expires after a day', async () => {
  store.clear(); store.set('moq:websocket-until', String(Date.now() - 1000));
  globalThis.WebTransport = NativeWT;
  const f = fake('webtransport');
  await connectRelay({ url: new URL('https://cdn.moq.pro/x') }, f.connect);
  assert.deepEqual(f.seen, ['function']);
});

test('WebTransport is restored even if connect throws synchronously', async () => {
  store.clear(); store.set('moq:websocket-until', String(Date.now() + 1000));
  globalThis.WebTransport = NativeWT;
  await assert.rejects(connectRelay({ url: new URL('https://cdn.moq.pro/x') }, () => { throw new Error('boom'); }));
  assert.equal(globalThis.WebTransport, NativeWT);
});

test('a browser without WebTransport never stores a skip', async () => {
  store.clear(); delete globalThis.WebTransport;
  const f = fake('websocket');
  await connectRelay({ url: new URL('https://cdn.moq.pro/x') }, f.connect);
  assert.equal(store.has('moq:websocket-until'), false);
});

function stalledConnect({ signal }) {
  return new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

test('leaving the room aborts an in-flight handshake without waiting for its timeout', async () => {
  const leave = new AbortController();
  const opening = connectRelay({ url: new URL('https://cdn.moq.pro/x'), signal: leave.signal }, stalledConnect);
  leave.abort();
  await assert.rejects(opening, { name: 'AbortError' });
  await assert.rejects(connectRelay({ url: new URL('https://cdn.moq.pro/x'), signal: leave.signal }, () => {
    assert.fail('an abandoned room started another transport');
  }), { name: 'AbortError' });
});

test('the handshake still has a timeout if the player stays', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const opening = connectRelay({ url: new URL('https://cdn.moq.pro/x') }, stalledConnect);
  t.mock.timers.tick(6000);
  await assert.rejects(opening, { name: 'TimeoutError' });
});

test('token renewal uses server time despite a skewed device clock', (t) => {
  const now = 1700000000000;
  for (const skew of [-3600000, 3600000]) {
    t.mock.method(Date, 'now', () => now + skew);
    const start = performance.now();
    const deadline = renewalDeadline({ expires: now / 1000 + 600, now });
    assert.ok(deadline >= start + 570000 && deadline <= performance.now() + 570000);
    t.mock.restoreAll();
  }
});

test('short or expired tokens wait before renewing', () => {
  const now = 1700000000000;
  for (const lifetime of [-1, 0, 20, 45, 60]) {
    const start = performance.now();
    const deadline = renewalDeadline({ expires: now / 1000 + lifetime, now });
    assert.ok(deadline >= start + 30000 && deadline <= performance.now() + 30000);
  }
});
