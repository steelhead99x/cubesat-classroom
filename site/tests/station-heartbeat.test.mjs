import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stationHeartbeat } from '../src/games/station-heartbeat.ts';

test('a private room peer gets fresh station updates even while the game is idle', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  let time = 0;
  const received = [];
  const station = stationHeartbeat(value => received.push(value), () => time);

  station.update('initial');
  time = 125;
  t.mock.timers.tick(125);
  station.update('intermediate');
  time = 175;
  t.mock.timers.tick(50);
  station.update('newer');
  assert.deepEqual(received, ['initial']);
  time = 200;
  t.mock.timers.tick(25);
  assert.deepEqual(received, ['initial', 'newer']);
  time = 2000;
  t.mock.timers.tick(1800);
  assert.deepEqual(received, ['initial', 'newer', 'newer']);

  time = 2050;
  t.mock.timers.tick(50);
  station.update('pending when stopped');
  station.stop();
  time = 3050;
  t.mock.timers.tick(1000);
  assert.deepEqual(received, ['initial', 'newer', 'newer']);
  station.update('new session');
  assert.deepEqual(received, ['initial', 'newer', 'newer', 'new session']);
  station.stop();
});
