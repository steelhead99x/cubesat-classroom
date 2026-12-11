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
  assert.match(game, /act === 'create-private'\) void startOnline\(Room\.newRoomCode\(cryptoRandom\), true\)/);
  assert.match(game, /data-act="create-private"/);
  const open = game.slice(game.indexOf('function openServerRoom'), game.indexOf('function joinTyped'));
  assert.match(open, /searchParams\.set\('mode', 'worker'\)/);
  assert.match(open, /searchParams\.delete\('private'\)/);
  // Only a typed code with no key goes to a server-run room. A reload or a saved seat never does,
  // and a private invite link that lost its key still asks for the full invite.
  const typed = game.slice(game.indexOf('function joinTyped'), game.indexOf('overlay.addEventListener', game.indexOf('function joinTyped')));
  assert.match(typed, /invite\.key === null && invite\.code !== PUBLIC_ROOM && !\/\[\?&\]private=1\\b\/\.test\(joinCode\)\) return openServerRoom\(`join=\$\{invite\.code\}`\)/);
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
