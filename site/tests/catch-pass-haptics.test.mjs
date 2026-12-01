import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Catch the Pass vibrates only after a trusted sound opt-in', () => {
  const game = readFileSync(new URL('../src/games/catch-the-pass/game.ts', import.meta.url), 'utf8');
  const radio = readFileSync(new URL('../src/games/radio-sound.ts', import.meta.url), 'utf8');
  const audio = readFileSync(new URL('../src/lib/game-audio.ts', import.meta.url), 'utf8');

  assert.match(game, /const sound = createRadioSound\(/);
  assert.match(game, /sound\.buzz\(/);
  assert.doesNotMatch(game, /navigator\.vibrate/);
  assert.match(audio, /let muted = true/);
  assert.match(radio, /function toggle\([^)]*\) \{\s*if \(!event\.isTrusted\) return;/);
  assert.match(radio, /buzz\([^)]*\) \{\s*if \(audio\.muted[^)]*\) return;/);
});
