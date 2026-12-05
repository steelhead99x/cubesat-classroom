import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as rules from '../src/games/hold-the-point/logic.mjs';

const payload = new URL('../src/games/classroom_games.wasm', import.meta.url);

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

test('Bevy power matches the fallback through eclipses, contacts, photos and recovery', async () => {
  const power = await import('../src/games/keep-the-lights-on/logic.mjs');
  const { instance } = await WebAssembly.instantiate(await readFile(payload));
  const engine = instance.exports;
  const loadNames = ['beacon', 'radio', 'camera'];
  let contacts = 0, photos = 0, recoveries = 0;
  for (const level of power.LEVELS) {
    for (const strategy of ['coast', 'survey', 'drain']) {
      const game = power.createGame(level);
      engine.power_start(level.orbits, level.eclipse, level.contacts, level.photos,
        Number(level.beaconRequired), level.contactS);
      for (const window of level.contactWindows) engine.power_window(window.phase, window.width);
      const set = (id, on) => {
        power.setLoad(game, loadNames[id], on);
        engine.power_load(id, Number(on));
      };
      for (let frame = 0; frame < 3000 && !game.ended; frame++) {
        if (strategy === 'survey') {
          if (!game.loads.radio && game.inContactWindow) set(1, true);
          if (game.loads.radio && !game.inContactWindow) set(1, false);
          if (!game.loads.camera && game.sunlit && game.photos < level.photos) set(2, true);
        } else if (strategy === 'drain') {
          if (!game.safeMode && !game.loads.radio) set(1, true);
          if (!game.safeMode && !game.loads.camera) set(2, true);
          if (game.safeMode) {
            power.recover(game);
            engine.power_recover();
            if (!game.safeMode) recoveries++;
          }
        }
        power.step(game, {}, 0.05);
        engine.power_tick(0.05);
        const fields = [game.t, game.phase, game.orbit, game.batteryWh, game.minBattery,
          +game.safeMode, +game.sunlit, +game.loads.beacon, +game.loads.radio, +game.loads.camera,
          game.radioOnS, game.cameraOnS, game.beaconOnS, game.contacts, game.photos,
          +game.inContactWindow, +game.ended, game.stars];
        for (const [field, expected] of fields.entries()) {
          const actual = engine.power_read(field);
          assert.ok(Math.abs(actual - expected) < 1e-8,
            `${level.id} ${strategy} frame ${frame} field ${field}: ${actual} vs ${expected}`);
        }
      }
      assert.ok(game.ended);
      contacts += game.contacts;
      photos += game.photos;
    }
  }
  assert.ok(contacts > 0 && photos > 0 && recoveries > 0);
});
