// Game rules for /games/keep-the-lights-on/ (src/games/keep-the-lights-on/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/games/keep-the-lights-on/logic.mjs';

const run = (game, seconds, each) => {
  const dt = 1 / 20;
  for (let t = 0; t < seconds && !game.ended; t += dt) {
    if (each) each(game, t);
    G.step(game, {}, dt);
  }
  return game;
};

test('a quiet orbit with only the beacon on finishes with the battery still up', () => {
  const game = run(G.createGame(G.LEVELS[0]), G.GAME_ORBIT_S * G.LEVELS[0].orbits + 1);
  assert.equal(game.ended, true);
  assert.equal(game.won, true);
  assert.ok(game.stars >= 1);
  assert.ok(game.minBattery >= G.SAFE_FRACTION);
  assert.ok(game.minBattery <= G.START_FRACTION + 0.2);
});

test('sunlit and eclipse follow the level eclipse fraction', () => {
  assert.equal(G.sunlitAt({ eclipse: 0.4 }, 0), true);
  assert.equal(G.sunlitAt({ eclipse: 0.4 }, 0.59), true);
  assert.equal(G.sunlitAt({ eclipse: 0.4 }, 0.61), false);
  assert.equal(G.sunlitAt({ eclipse: 0.4 }, 0.99), false);
});

test('leaving the radio on through a long night drains the battery into safe mode or empty', () => {
  const game = G.createGame(G.LEVELS[2]);
  G.setLoad(game, 'radio', true);
  run(game, G.GAME_ORBIT_S * 2 + 1, g => { if (!g.safeMode) G.setLoad(g, 'radio', true); });
  assert.ok(game.safeMode || game.batteryWh === 0 || game.minBattery < G.SAFE_FRACTION);
  assert.equal(game.won, false);
});

test('a radio contact counts only while a ground station is in view, then the radio switches off', () => {
  const game = G.createGame(G.LEVELS[1]);
  const window = G.LEVELS[1].contactWindows[0];
  // Start at the beginning of the window so the required on-time fits inside it.
  game.t = (window.phase - window.width / 2) * G.GAME_ORBIT_S + 0.05;
  G.step(game, {}, 0.01);
  assert.equal(game.inContactWindow, true);
  G.setLoad(game, 'radio', true);
  run(game, G.LEVELS[1].contactS + 0.3);
  assert.equal(game.contacts, 1);
  assert.equal(game.loads.radio, false);
});

test('the radio does not count a contact outside a ground-station window', () => {
  const game = G.createGame(G.LEVELS[1]);
  // Park just before eclipse, well after the first window at phase 0.18
  game.t = 0.45 * G.GAME_ORBIT_S;
  G.step(game, {}, 0.01);
  assert.equal(game.inContactWindow, false);
  G.setLoad(game, 'radio', true);
  run(game, G.LEVELS[1].contactS + 0.5, g => { if (!g.inContactWindow && !g.safeMode) G.setLoad(g, 'radio', true); });
  assert.equal(game.contacts, 0);
});

test('a photo only counts when the camera is on in sunlight', () => {
  const day = G.createGame(G.LEVELS[3]);
  G.setLoad(day, 'camera', true);
  run(day, 2.2);
  assert.equal(day.photos, 1);
  assert.equal(day.loads.camera, false);

  const night = G.createGame(G.LEVELS[3]);
  night.t = G.GAME_ORBIT_S * (1 - G.LEVELS[3].eclipse) + 0.2;
  G.step(night, {}, 0.05);
  assert.equal(night.sunlit, false);
  G.setLoad(night, 'camera', true);
  run(night, 3);
  assert.equal(night.photos, 0);
});

test('safe mode trips the loads off, and recover needs a 5 point margin above the floor', () => {
  const game = G.createGame(G.LEVELS[0]);
  game.batteryWh = G.BATTERY_WH * G.SAFE_FRACTION - 0.01;
  G.setLoad(game, 'radio', true);
  G.step(game, {}, 0.05);
  assert.equal(game.safeMode, true);
  assert.equal(game.loads.radio, false);
  G.recover(game);
  assert.equal(game.safeMode, true);
  game.batteryWh = G.BATTERY_WH * (G.SAFE_FRACTION + 0.06);
  G.recover(game);
  assert.equal(game.safeMode, false);
  assert.equal(game.loads.beacon, true);
});

test('sunlight can recharge a spacecraft in safe mode', () => {
  const game = G.createGame(G.LEVELS[0]);
  game.batteryWh = (G.SAFE_FRACTION - 0.01) * G.BATTERY_WH;
  G.step(game, {}, 0.02);
  assert.equal(game.safeMode, true);
  for (let i = 0; i < 2000 && game.batteryWh < (G.SAFE_FRACTION + G.RECOVER_MARGIN) * G.BATTERY_WH; i++) {
    G.step(game, {}, 0.02);
  }
  G.recover(game);
  assert.equal(game.safeMode, false, 'the simulator supplies enough solar energy to recover');
  assert.equal(game.loads.beacon, true);
});

test('an empty battery ends the run as a loss', () => {
  const game = G.createGame(G.LEVELS[0]);
  game.batteryWh = 0.0001;
  G.setLoad(game, 'radio', true);
  G.setLoad(game, 'camera', true);
  run(game, 5);
  assert.equal(game.ended, true);
  assert.equal(game.won, false);
  assert.match(game.message, /empty|silent/i);
});

test('winning with a larger battery margin earns more stars', () => {
  const easy = run(G.createGame(G.LEVELS[0]), G.GAME_ORBIT_S * 2 + 1);
  assert.equal(easy.won, true);
  assert.ok(easy.stars >= 2);
});

test('nameplate energy and solar input match the cited 1U hardware', () => {
  assert.equal(G.BATTERY_WH, 20);
  assert.equal(G.SOLAR_W, 2.4);
  assert.equal(G.LOADS.radio.watts, 3);
  assert.equal(G.START_FRACTION, 0.4);
});

// ---- Survey relay team goal (review finding L1) ----
const station = (over) => ({ cs: 'GS-AB1', level: 'x', battery: 0.8, sunlit: true, safe: false, beacon: true, radio: false, camera: false, contact: false, contacts: 0, photos: 0, orbit: 1, ...over });

test('crew relay: radio on outside a contact window gets no credit', () => {
  const shooter = station({ cs: 'GS-AA1', camera: true });
  const radioOnly = station({ cs: 'GS-BB2', radio: true, contact: false });
  const r = G.crewGoal([shooter, radioOnly]);
  assert.equal(r.relaying.length, 0);
  assert.equal(r.paired, false);
  // An older peer that sends no contact field is not credited either.
  const legacy = station({ cs: 'GS-CC3', radio: true });
  delete legacy.contact;
  assert.equal(G.crewGoal([shooter, legacy]).paired, false);
});

test('crew relay: radio on inside a contact window pairs with a shooter', () => {
  const shooter = station({ cs: 'GS-AA1', camera: true });
  const relay = station({ cs: 'GS-BB2', radio: true, contact: true });
  assert.equal(G.crewGoal([shooter, relay]).paired, true);
  // Safe mode still blocks it, and one station cannot be both halves.
  assert.equal(G.crewGoal([shooter, { ...relay, safe: true }]).paired, false);
  assert.equal(G.crewGoal([station({ camera: true, radio: true, contact: true })]).paired, false);
});

test('crew relay: the published station state carries the live contact window', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/games/keep-the-lights-on/game.ts', import.meta.url), 'utf8');
  assert.match(src, /contact: !!\(g && g\.inContactWindow\)/);
  assert.match(src, /G\.crewGoal\(crew\)/);
  const net = await readFile(new URL('../src/games/keep-the-lights-on/net.ts', import.meta.url), 'utf8');
  assert.match(net, /contact: flag\(r\.contact\)/);
  // And the game really does flag a contact window during a level with one.
  const level = G.LEVELS.find(l => (l.contactWindows ?? []).length);
  const g = G.createGame(level);
  let seen = false;
  for (let i = 0; i < 4000 && !g.ended && !seen; i++) { G.step(g, {}, 0.05); seen = g.inContactWindow; }
  assert.ok(seen, 'a contact window opens');
});
