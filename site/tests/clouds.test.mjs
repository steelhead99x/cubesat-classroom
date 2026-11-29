import test from 'node:test';
import assert from 'node:assert/strict';
import { driftCloud } from '../src/games/clouds.mjs';

test('clouds drift continuously in both directions and wrap only outside viewport margins', () => {
  assert.equal(driftCloud(20, 10, .5, 0, 100, 10), 25);
  assert.equal(driftCloud(20, -10, .5, 0, 100, 10), 15);
  assert.equal(driftCloud(105, 10, .5, 0, 100, 10), -10);
  assert.equal(driftCloud(-9, -4, .5, 0, 100, 10), 109);
  assert.equal(driftCloud(-20, -10, .5, -30, 110, 10), -25);
});
