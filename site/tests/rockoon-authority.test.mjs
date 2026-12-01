import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRoom, ROOM_LIFETIME_MS } from '../src/games/rockoon-wars/authority.mjs';
import { matchFor, apply } from '../src/games/rockoon-wars/room.mjs';
import { fingerprint } from '../src/games/rockoon-wars/logic.mjs';
import worker from '../src/worker.mjs';

function lobby(rules) {
  let room = null, now = 1_000_000;
  const send = (kind, ticket, args = {}) => {
    const result = handleRoom(structuredClone(room), { kind, ticket, rules, ...args }, now);
    room = result.room;
    return result;
  };
  const a = send('create').body.seat;
  const b = send('join').body.seat;
  return { a, b, send, begin() { return send('start', a.ticket).body.state; },
    advance(ms) { now += ms; }, get room() { return room; } };
}

test('a settled shop survives creator reload and late or duplicate submissions', () => {
  const { a, b, send, begin } = lobby();
  const watcher = send('join').body.seat;
  assert.equal(send('start', b.ticket).body.state.host, null);
  assert.deepEqual(begin().host.order, [a.player, b.player, watcher.player]);
  send('shop', a.ticket, { version: 0, buys: ['rocket'] });
  send('shop', a.ticket, { version: 0, buys: ['big'] });
  send('shop', b.ticket, { version: 0, buys: [] });
  const committed = send('shop', watcher.ticket, { version: 0, buys: [] }).body.state;
  assert.deepEqual(committed.actions, [{ kind: 'shop', buys: [['rocket'], [], []] }]);
  const rejoined = send('join', a.ticket).body;
  assert.equal(rejoined.seat.player, a.player);
  assert.deepEqual(rejoined.state, committed);
  assert.deepEqual(send('shop', a.ticket, { version: 0, buys: ['dirt'] }).body.state, committed);
});

test('a scheduled skip wins over a late shot and every seat replays one history', () => {
  const game = lobby();
  const { a, b, send, begin } = game;
  begin();
  send('shop', a.ticket, { version: 0, buys: [] });
  let state = send('shop', b.ticket, { version: 0, buys: [] }).body.state;
  const who = state.waiting.ids[0] === a.player ? a : b;
  const other = who === a ? b : a;
  const shot = { angle: 90, power: 40, weapon: 'baby' };
  assert.equal(send('fire', who.ticket, { version: 1, shot }).body.state.actions.length, 1);
  send('rise', who.ticket, { version: 1 });
  game.advance(120_000);
  assert.equal(send('fire', who.ticket, { version: 1, shot }).body.state.actions.at(-1).kind, 'skip');
  send('rise', other.ticket, { version: 2 });
  assert.equal(send('fire', who.ticket, { version: 2, shot }).body.state.actions.length, 2);
  state = send('fire', other.ticket, { version: 2, shot }).body.state;
  assert.deepEqual(state.actions.at(-1), { kind: 'fire', shot });
  const retry = send('fire', other.ticket, { version: 2, shot: { ...shot, angle: 80 } }).body.state;
  assert.deepEqual(retry, state);
  assert.deepEqual(send('join', who.ticket).body.state, state);
  const replay = matchFor(state.host);
  for (const action of state.actions) apply(replay, action);
  assert.equal(fingerprint(replay), fingerprint(game.room.match));
});

test('stored ring and checkout rooms keep their rules across reconnects and replay', () => {
  for (const rules of [undefined, '501']) {
    const game = lobby(rules);
    const { a, b, send, begin } = game;
    const otherRules = rules === '501' ? undefined : '501';
    assert.equal(send('join', a.ticket, { rules: otherRules }).status, 404);
    assert.equal(begin().host.rules, rules);
    if (!rules) delete game.room.match.rules; // A ring room persisted by a previous release.
    send('shop', a.ticket, { version: 0, buys: [] });
    const shop = send('shop', b.ticket, { version: 0, buys: [] }).body.state;
    const seat = shop.waiting.ids[0] === a.player ? a : b;
    send('rise', seat.ticket, { version: 1 });
    send('fire', seat.ticket, { version: 1, shot: { angle: 85, power: 55, weapon: 'baby' } });
    const rejoined = send('join', a.ticket).body;
    assert.equal(rejoined.seat.player, a.player);
    assert.equal(rejoined.state.host.rules, rules);
    const replay = matchFor(rejoined.state.host);
    for (const action of rejoined.state.actions) apply(replay, action);
    assert.equal(replay.rules, rules ?? 'ring');
    assert.equal(fingerprint(replay), fingerprint(game.room.match));
  }
});

test('a creator who leaves the lobby can be replaced, and the room expires', () => {
  const game = lobby();
  game.advance(25_000);
  game.send('sync', game.b.ticket);
  game.advance(5_001);
  const friend = game.send('join').body.seat;
  assert.equal(game.send('sync', game.a.ticket).status, 403);
  assert.deepEqual(game.send('start', game.b.ticket).body.state.host.order, [game.b.player, friend.player]);
  game.advance(ROOM_LIFETIME_MS);
  assert.equal(game.send('sync', game.b.ticket).status, 404);
  const replacement = game.send('create').body;
  assert.equal(replacement.state.host, null);
  assert.equal(game.send('sync', game.b.ticket).status, 403);
});

test('invalid shop payloads cannot settle the shop, and missing picks expire', () => {
  const game = lobby();
  const { a, b, send, begin } = game;
  begin();
  assert.deepEqual(send('shop', a.ticket, { version: 0, buys: ['__proto__'] }).body.state.waiting.ids, [a.player, b.player]);
  send('shop', b.ticket, { version: 0, buys: ['rocket'] });
  game.advance(120_000);
  assert.deepEqual(send('shop', a.ticket, { version: 0, buys: ['dirt'] }).body.state.actions,
    [{ kind: 'shop', buys: [[], ['rocket']] }]);
});

test('the Worker bounds and rate-limits the new same-origin endpoint', async () => {
  const calls = [];
  const limiter = { limit: async () => ({ success: true }) };
  const env = {
    GAME_TOKEN_LIMIT: limiter, ROCKOON_REQUEST_LIMIT: limiter,
    ROCKOON_ROOMS: { getByName: name => ({ request: async body => {
      calls.push({ name, body });
      return { status: 200, body: { ok: true } };
    } }) },
  };
  const post = (body, opts = {}) => worker.fetch(new Request('https://cubesatclass.org/api/games/rockoon-room', {
    method: 'POST', headers: { origin: 'https://cubesatclass.org', 'content-type': 'application/json', ...opts },
    body: JSON.stringify(body),
  }), env);
  assert.equal((await post({ room: 'K7QX2', kind: 'join' }, { origin: 'https://example.com' })).status, 403);
  assert.equal((await post({ room: 'K7QX2', kind: 'sync' })).status, 403);
  assert.equal((await post({ room: 'K7QX2', kind: 'join', extra: 'x'.repeat(1100) })).status, 413);
  assert.equal(calls.length, 0);
  assert.equal((await post({ room: 'K7QX2', kind: 'join' })).status, 200);
  assert.equal(calls[0].name, 'K7QX2');
  const limitedKeys = [];
  env.ROCKOON_REQUEST_LIMIT = { limit: async ({ key }) => { limitedKeys.push(key); return { success: false }; } };
  const sync = { room: 'K7QX2', kind: 'sync', ticket: 'a'.repeat(48) };
  const limited = await post(sync, { 'cf-connecting-ip': '2001:db8:1:2::1' });
  assert.equal((await post(sync, { 'cf-connecting-ip': '2001:db8:1:2::abcd' })).status, 429);
  assert.equal(limitedKeys.length, 2);
  assert.equal(limitedKeys[0], limitedKeys[1]);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal(calls.length, 1);
  assert.equal((await post({ room: 'K7QX2', kind: '501:join' })).status, 200);
  assert.equal(calls[1].name, '501:K7QX2');
  assert.equal(calls[1].body.rules, '501');
  assert.equal(calls[1].body.kind, 'join');
  assert.equal((await post({ room: 'K7QX2', kind: '501:unknown' })).status, 400);
  assert.equal(calls.length, 2);
});

test('lobby retries keep the same seat and only the host can remove or select other seats', () => {
  const { a, b, send } = lobby();
  const ticket = '7'.repeat(48);
  const joined = send('join', ticket).body.seat;
  assert.equal(send('join', ticket).body.seat.player, joined.player);
  assert.equal(send('create', a.ticket).body.seat.player, a.player);
  assert.equal(send('create', b.ticket).status, 409);
  assert.equal(send('remove', b.ticket, { player: joined.player }).body.state.people.length, 3);
  assert.equal(send('remove', a.ticket, { player: joined.player }).body.state.people.length, 2);
  assert.equal(send('sync', ticket).status, 403);
  const stale = send('start', a.ticket, { players: [a.player, joined.player] });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.state.host, null);
  assert.deepEqual(stale.body.state.people.map(person => person.player), [a.player, b.player]);
  assert.match(stale.body.error, /lobby changed/);
  assert.deepEqual(send('start', a.ticket, { players: [a.player, b.player] }).body.state.host.order, [a.player, b.player]);
});

test('after a shot, the next crew gets a full turn after it is ready', () => {
  const game = lobby();
  const { a, b, send, begin } = game;
  begin();
  send('shop', a.ticket, { version: 0, buys: [] });
  const first = send('shop', b.ticket, { version: 0, buys: [] }).body.state;
  const shooter = first.waiting.ids[0] === a.player ? a : b;
  const next = shooter === a ? b : a;
  send('rise', shooter.ticket, { version: 1 });
  const result = send('fire', shooter.ticket, { version: 1, shot: { angle: 90, power: 40, weapon: 'baby' } }).body.state;
  assert.equal(result.awaitingReady, true);
  game.advance(9_000);
  assert.equal(send('ready', shooter.ticket, { version: 2 }).body.state.awaitingReady, true);
  const { state: ready, serverNow } = send('ready', next.ticket, { version: 2 }).body;
  assert.equal(ready.deadline - serverNow, 15_000);
  assert.equal(ready.awaitingReady, false);
  assert.equal(ready.deadline, first.deadline + 9_000);
  game.advance(14_999);
  assert.equal(send('sync', next.ticket).body.state.actions.length, 2);
  game.advance(1);
  assert.equal(send('sync', next.ticket).body.state.actions.at(-1).kind, 'skip');
});
