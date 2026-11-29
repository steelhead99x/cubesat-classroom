import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Catch the Pass vibrates only after a trusted sound opt-in', () => {
  const code = readFileSync(new URL('../src/games/catch-the-pass/game.ts', import.meta.url), 'utf8');
  assert.match(code, /let hapticsAllowed = false/);
  assert.match(code, /if \(e\.isTrusted\) hapticsAllowed = soundOn/);
  assert.match(code, /if \(!hapticsAllowed \|\| !soundOn\) return/);
  assert.equal([...code.matchAll(/navigator\.vibrate/g)].length, 1);
});
