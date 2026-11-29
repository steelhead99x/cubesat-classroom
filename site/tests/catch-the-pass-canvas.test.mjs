import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const game = readFileSync(join(here, '../src/games/catch-the-pass/game.ts'), 'utf8');
const page = readFileSync(join(here, '../src/pages/games/catch-the-pass.astro'), 'utf8');

// The crew room (with its invite QR canvas) sits inside the game root, before the sky.
// A bare 'canvas' selector picks the QR canvas and the sky never draws.
test('Catch the Pass draws on the sky canvas, not the room invite QR canvas', () => {
  assert.match(page, /<CrewRoom/);
  assert.match(page, /<div class="stage"[^>]*>\s*<canvas/);
  assert.match(game, /const canvas = \$<HTMLCanvasElement>\('\.stage canvas'\)/);
  assert.doesNotMatch(game, /\$<HTMLCanvasElement>\('canvas'\)/);
});
