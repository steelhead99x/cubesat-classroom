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
  // A code with no key belongs to a server-run room; a bad key still asks for the full invite.
  assert.match(game, /if \(existingKey === null \|\| existingKey === undefined\) return openServerRoom\(`join=\$\{code\}`\);/);
  assert.match(workerGame, /if \(location\.hash === '#new' \|\| Room\.ROOM_CODE\.test\(sentToJoin\)\)/);
});
