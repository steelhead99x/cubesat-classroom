import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as rules from '../src/games/hold-the-point/logic.mjs';

const payload = new URL('../src/games/hold-the-point/classroom_games.wasm', import.meta.url);

test('Bevy pointing matches the browser fallback across all levels and restarts', async () => {
  const { instance } = await WebAssembly.instantiate(await readFile(payload));
  const { pointing_start: start, pointing_tick: tick, pointing_read: read } = instance.exports;
  for (const level of rules.LEVELS) {
    for (const steer of [false, true]) {
      const game = rules.createGame(level);
      start(level.duration, level.distNm, level.distPeriod, level.contactStart, level.contactEnd,
        level.holdS, level.startDeg, level.startRate);
      for (let frame = 0; frame < 2500 && !game.ended; frame++) {
        const command = steer ? [1, 0, -1, 0][Math.floor(frame / 125) % 4] : 0;
        rules.setCommand(game, command);
        rules.step(game, {}, 0.02);
        tick(command, 0.02);
        const expected = [game.t, game.thetaDeg, game.omegaDegS, game.h, +game.saturated,
          +game.inContact, game.holdS, game.peakAbs, +game.ended, game.stars];
        for (const [field, value] of expected.entries()) {
          assert.ok(Math.abs(read(field) - value) < 1e-8,
            `${level.id} frame ${frame} field ${field}: ${read(field)} vs ${value}`);
        }
      }
      assert.ok(game.ended);
    }
  }
});
