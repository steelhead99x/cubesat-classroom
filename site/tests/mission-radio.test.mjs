import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LOCK_RANGE_KHZ,
  PACKET_COUNT,
  TUNE_LIMIT_KHZ,
  canDecode,
  radioWindow,
} from '../src/components/missions/radio-logic.mjs';

test('an overhead pass moves from positive Doppler on approach to negative Doppler on departure', () => {
  const windows = Array.from({ length: PACKET_COUNT }, (_, index) => radioWindow(index));

  assert.ok(windows[0].offsetKHz > 9);
  assert.ok(windows.at(-1).offsetKHz < -9);
  assert.ok(windows[5].elevation > 65);
  assert.ok(windows[5].rangeKm < windows[0].rangeKm);

  for (const [index, window] of windows.entries()) {
    assert.ok(window.elevation > 0);
    assert.ok(Math.abs(window.offsetKHz) <= TUNE_LIMIT_KHZ);
    assert.ok(Math.abs(window.offsetKHz + windows[PACKET_COUNT - index - 1].offsetKHz) < 1e-9);
    if (index > 0) assert.ok(window.offsetKHz < windows[index - 1].offsetKHz);
  }
});

test('the receiver can decode every window with its half-kilohertz tuning dial', () => {
  for (let index = 0; index < PACKET_COUNT; index++) {
    const window = radioWindow(index);
    const tuned = Math.round(window.offsetKHz * 2) / 2;
    assert.ok(canDecode(window, tuned));
    assert.ok(!canDecode(window, window.offsetKHz + LOCK_RANGE_KHZ + 0.01));
    assert.ok(!canDecode(window, window.offsetKHz - LOCK_RANGE_KHZ - 0.01));
  }
});
