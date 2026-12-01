import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTACT_SECONDS, TARGETS, inFootprint, sendStrips } from '../src/components/missions/picture-logic.mjs';

test('each imaging window includes exactly the expected exposure times', () => {
  for (const target of TARGETS) {
    assert.equal(inFootprint(target, target.center - target.tolerance - 1), false);
    assert.equal(inFootprint(target, target.center - target.tolerance), true);
    assert.equal(inFootprint(target, target.center + target.tolerance), true);
    assert.equal(inFootprint(target, target.center + target.tolerance + 1), false);
  }
});

test('all destinations have a way to return essential evidence within contact', () => {
  for (const { required } of TARGETS) {
    const { received, used } = sendStrips(required);
    assert.deepEqual(received, required);
    assert.ok(used <= CONTACT_SECONDS);
  }
});

test('downlink stops at the first strip too large for the remaining window', () => {
  assert.deepEqual(sendStrips([1, 3, 0, 2]), { received: [1, 3], used: 8 });
  assert.deepEqual(sendStrips([0, 1, 2, 3]), { received: [0, 1, 2], used: 9 });
  assert.deepEqual(sendStrips([]), { received: [], used: 0 });
});
