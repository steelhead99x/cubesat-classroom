// WCAG 2.3.1 (three flashes or below): full-screen washes are rate-capped and off with reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLASH_GAP_MS, flashGuard } from '../src/games/flash-guard.mjs';

test('a burst of events starts at most three washes in any one second', () => {
  const allow = flashGuard();
  const starts = [];
  for (let t = 0; t <= 5000; t += 16) if (allow(t)) starts.push(t); // an event every frame for 5 s
  for (const s of starts) assert.ok(starts.filter(o => o >= s && o < s + 1000).length <= 3, `window at ${s} ms`);
  assert.ok(FLASH_GAP_MS > 1000 / 3);
});

test('no washes with reduced motion', () => {
  const allow = flashGuard();
  for (let t = 0; t < 2000; t += 50) assert.equal(allow(t, true), false);
});

test('the games with full-screen washes go through the guard', () => {
  const src = f => readFileSync(new URL(`../src/games/${f}`, import.meta.url), 'utf8');
  const beacon = src('read-the-beacon/game.ts');
  assert.match(beacon, /flashGuard\(\)/);
  assert.doesNotMatch(beacon, /flash = \{ color: /, 'Read the Beacon sets its wash only through washWith');
  const kit = src('field-kit.ts');
  assert.match(kit, /flash\(color\) \{[^}]*mayFlash\(now, reduced\.matches\)/);
});

test('rocket impacts never start a full-screen wash and orbit success uses the shared guard', () => {
  const src = f => readFileSync(new URL(`../src/games/${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(src('rockoon-wars/render.ts'), /#flash/);
  assert.match(src('pick-the-orbit/game.ts'), /if \(mayFlash\(performance\.now\(\), reduced\.matches\)\) flashHit = /);
});
