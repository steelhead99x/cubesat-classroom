import assert from 'node:assert/strict';
import test from 'node:test';

import { advanceFlight, RESERVE, SECTORS, startFlight } from '../src/components/missions/power-logic.mjs';

function fly(cameraSectors, radioSectors) {
  return SECTORS.reduce((flight, _sector, index) => advanceFlight(flight, {
    camera: cameraSectors.includes(index + 1),
    radio: radioSectors.includes(index + 1),
  }), startFlight());
}

test('queues two photos and sends them in contact with battery to spare', () => {
  const plan = fly([2, 6], [8]);
  assert.equal(plan.status, 'complete');
  assert.equal(plan.sent, 2);
  assert.ok(plan.battery >= RESERVE);
});

test('a charged battery alone fails the photo mission', () => {
  const plan = fly([], [8]);
  assert.equal(plan.status, 'failed');
  assert.equal(plan.sent, 0);
  assert.ok(plan.battery >= RESERVE);
});

test('stored photos cannot be sent outside the contact window', () => {
  const plan = fly([2, 6], [7]);
  assert.equal(plan.status, 'failed');
  assert.equal(plan.photos, 2);
  assert.equal(plan.sent, 0);
});

test('crossing the reserve in shadow ends the flight', () => {
  const plan = fly([2, 3, 4, 6], []);
  assert.equal(plan.status, 'failed');
  assert.ok(plan.step < SECTORS.length);
  assert.ok(plan.battery < RESERVE);
});
