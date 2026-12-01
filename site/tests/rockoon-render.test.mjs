import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasSurface, makeAimGuide, sameTerrain } from '../src/games/rockoon-wars/canvas-scene.mjs';
import * as G from '../src/games/rockoon-wars/logic.mjs';

test('Rockoon backs the canvas at device resolution within its pixel and edge budgets', () => {
  assert.deepEqual(canvasSurface(390, 300, 3), { dpr: 3, width: 1170, height: 900 });
  const wide = canvasSurface(2560, 1440, 2);
  assert.ok(wide.width * wide.height <= 3_000_000);
  assert.ok(wide.width / wide.height - 2560 / 1440 < 0.002);
  const extreme = canvasSurface(6000, 160, 2);
  assert.equal(extreme.width, 4096);
  assert.ok(extreme.height > 1);
});

test('Rockoon reuses guides across frames and refreshes them after aim, in-place impact, or a new field', () => {
  const match = G.createMatch({ seed: 55, players: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Bravo' }] });
  G.startRound(match);
  const readGuide = makeAimGuide();
  const first = readGuide(match);
  assert.deepEqual(first.preview, G.aimPreview(match, 40));
  assert.equal(readGuide(match), first);

  const unit = match.field.units[match.turn];
  unit.angle += 4;
  unit.power += 3;
  const adjusted = readGuide(match);
  assert.notEqual(adjusted.preview, first.preview);
  assert.deepEqual(adjusted.preview, G.aimPreview(match, 40));
  assert.equal(adjusted.targetPreview, first.targetPreview);

  const snapshot = match.field.terrain.slice();
  assert.ok(sameTerrain(snapshot, match.field.terrain));
  match.field.terrain[unit.x] -= 6;
  assert.ok(!sameTerrain(snapshot, match.field.terrain));
  G.fire(match, { angle: unit.angle, power: unit.power, weapon: unit.weapon });
  const next = readGuide(match);
  assert.notEqual(next.preview, adjusted.preview);
  assert.notEqual(next.targetPreview, adjusted.targetPreview);
  assert.deepEqual(next.preview, G.aimPreview(match, 40));

  match.field = structuredClone(match.field);
  assert.notEqual(readGuide(match), next);
});
