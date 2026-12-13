import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const game = readFileSync(join(here, '../src/games/rockoon-wars/game.ts'), 'utf8');

test('Rockoon Battle opens on the hillside with a two-crew local game', () => {
  assert.match(game, /else if \(!joinCode\) startLocal\(2\);/);
});

test('an invite opened in this tab still reaches the join screen from the local game', () => {
  const at = game.indexOf("window.addEventListener('hashchange'");
  assert.ok(at > 0);
  const handler = game.slice(at, game.indexOf('\n  });', at));
  assert.match(handler, /mode !== 'menu' && mode !== 'local'/);
  assert.match(handler, /if \(link \|\|/);
  assert.match(handler, /menuStep = 'join';/);
  assert.match(handler, /render\(\);/);
});

const workerGame = readFileSync(join(here, '../src/games/rockoon-wars/worker-game.ts'), 'utf8');

test('Make a room opens a server-run room; a private room stays end-to-end encrypted', () => {
  assert.match(game, /act === 'create'\) openServerRoom\('new'\)/);
  assert.match(game, /act === 'create-private'\) \{ let code; do code = Room\.newRoomCode\(cryptoRandom\); while \(code === PUBLIC_ROOM\); void startOnline\(code, true\); \}/);
  assert.match(game, /data-act="create-private"/);
  const open = game.slice(game.indexOf('function openServerRoom'), game.indexOf('function joinTyped'));
  assert.match(open, /searchParams\.set\('mode', 'worker'\)/);
  assert.match(open, /searchParams\.delete\('private'\)/);
  // Only a typed code with no key goes to a server-run room. A reload or a saved seat never does,
  // and a private invite link that lost its key still asks for the full invite.
  const typed = game.slice(game.indexOf('function joinTyped'), game.indexOf('overlay.addEventListener', game.indexOf('function joinTyped')));
  assert.match(typed, /invite\.key === null && invite\.code !== PUBLIC_ROOM && !privateInvite\(joinCode, invite\.code\)\) return openServerRoom\(`join=\$\{invite\.code\}`\)/);
  const start = game.slice(game.indexOf('async function startOnline'), game.indexOf('function adoptHost'));
  assert.doesNotMatch(start, /openServerRoom/);
  assert.match(workerGame, /if \(location\.hash === '#new' \|\| Room\.ROOM_CODE\.test\(sentToJoin\)\)/);
});

test('server-run rooms keep their own seats and never draw the public lobby code', async () => {
  const { loadSeat, saveSeat } = await import('../src/games/rockoon-wars/seat.mjs');
  const map = new Map();
  const store = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  const encrypted = { player: '0123456789ab', ticket: 'A'.repeat(43), creator: true, joined: 1 };
  const server = { player: 'ba9876543210', ticket: 'b'.repeat(48), creator: false, joined: 2 };
  assert.ok(saveSeat(store, 'K7QX2', encrypted));
  assert.ok(saveSeat(store, 'K7QX2', server, true));
  assert.equal(loadSeat(store, 'K7QX2').player, encrypted.player);
  assert.equal(loadSeat(store, 'K7QX2', true).player, server.player);
  assert.match(workerGame, /while \(code === 'PUBLC'\)/);
  assert.doesNotMatch(workerGame, /startOnline\(Room\.newRoomCode/);
});

test('a server-run seat saved under the old key moves to its own key', async () => {
  const { loadSeat } = await import('../src/games/rockoon-wars/seat.mjs');
  const map = new Map();
  const store = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
  map.set('rockoon-501-seat:K7QX2', JSON.stringify({ player: 'ba9876543210', ticket: 'c'.repeat(48), creator: true, joined: 5 }));
  assert.equal(loadSeat(store, 'K7QX2', true).player, 'ba9876543210');
  assert.ok(map.has('rockoon-501-seat:server:K7QX2') && !map.has('rockoon-501-seat:K7QX2'));
  // An encrypted seat (a relay ticket) stays where it is.
  map.set('rockoon-501-seat:M3RT8', JSON.stringify({ player: '0123456789ab', ticket: 'A'.repeat(43), creator: false, joined: 1 }));
  assert.equal(loadSeat(store, 'M3RT8', true), null);
  assert.ok(map.has('rockoon-501-seat:M3RT8'));
});

test('a join from a private invite page never goes to the game server', () => {
  const typed = game.slice(game.indexOf('function privateInvite'), game.indexOf('function joinTyped'));
  // A pasted link decides for itself; the page's own invite counts only for its own room.
  assert.match(typed, /url\.searchParams\.get\('private'\) === '1' \|\| new URLSearchParams\(url\.hash\.slice\(1\)\)\.has\('key'\)/);
  assert.match(typed, /if \(fragment\.get\('room'\)\?\.toUpperCase\(\) === code\) return here\.searchParams\.get\('private'\) === '1' \|\| fragment\.has\('key'\)/);
  assert.match(typed, /sessionStorage\.getItem\('rockoon-501-room'\) === code/);
  assert.match(game, /while \(code === PUBLIC_ROOM\)/);
});

test('an explicit #online link wins over a room this tab was in, and pending tickets are held', () => {
  const start = game.slice(game.indexOf('Reloaded into a room this tab has a seat in'));
  assert.ok(start.indexOf("location.hash === '#online'") < start.indexOf('else if (saved)'));
  assert.match(workerGame, /const held = await holdTicket\(pending\)/);
  assert.match(workerGame, /if \(saveSeat\(store, code, .*, true\)\) clearPending\(store, code\)/);
  assert.match(workerGame, /joinedByCode = !pending\.create/);
});

test('every server-run ticket is held before it is saved for a reload', () => {
  const start = workerGame.slice(workerGame.indexOf('async function startOnline'));
  const hold = start.indexOf("if (ticket !== saved?.ticket && !heldTicket(ticket))");
  assert.ok(hold > 0 && hold < start.indexOf('store?.setItem(PENDING + code'));
});
