import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stationHeartbeat } from '../src/games/station-heartbeat.ts';

test('a private room peer gets fresh station updates even while the game is idle', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let time = 0;
  const received = [];
  const station = stationHeartbeat(value => received.push(value), () => time);

  station.update('initial');
  time = 125;
  station.update('newer');
  assert.deepEqual(received, ['initial']);
  time = 1000;
  t.mock.timers.tick(1000);
  assert.deepEqual(received, ['initial', 'newer']);

  station.stop();
  time = 2000;
  t.mock.timers.tick(1000);
  assert.deepEqual(received, ['initial', 'newer']);
  station.update('new session');
  assert.deepEqual(received, ['initial', 'newer', 'new session']);
  station.stop();
});
