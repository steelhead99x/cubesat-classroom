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
