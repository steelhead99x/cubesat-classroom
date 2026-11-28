// Game rules for /games/recovery-clock/ (src/games/recovery-clock/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/games/recovery-clock/logic.mjs';

const byId = id => R.LEVELS.find(l => l.id === id);

test('each motor curve adds up to its certified total impulse', () => {
  for (const motor of Object.values(R.MOTORS)) {
    let impulse = 0;
    for (let t = 0; t < motor.burn; t += 0.0005) impulse += R.thrustAt(motor, t) * 0.0005;
    assert.ok(Math.abs(impulse - motor.impulse) < 0.05, `${motor.name}: ${impulse.toFixed(2)} N·s`);
    assert.ok(R.thrustAt(motor, 0.2) <= motor.peak + 1e-9);
  }
});

test('descent speeds match v = √(2mg/ρCdA) for a 58 g rocket', () => {
  const m = 0.045 + R.MOTORS.C6.loaded - R.MOTORS.C6.prop;
  assert.ok(Math.abs(R.terminal(m, R.chuteCdA(0.30)) - 4.2) < 0.1);
  assert.ok(Math.abs(R.terminal(m, R.chuteCdA(0.45)) - 2.8) < 0.1);
  assert.ok(Math.abs(R.terminal(m, R.chuteCdA(0.60)) - 2.1) < 0.1);
});

test('a C6 sport rocket reaches roughly 300 m and ejects near the top', () => {
  const game = R.createGame(byId('breezy'));
  R.launch(game);
  while (game.phase !== 'falling' && !game.ended) R.step(game, 1 / 60);
  assert.ok(game.apogee > 250 && game.apogee < 340, String(game.apogee));
  assert.ok(Math.abs(game.vy) < 10, 'ejects close to apogee');
});

test('never opening the chute is a crash', () => {
  const game = R.simulate(byId('first-flight'));
  assert.equal(game.won, false);
  assert.equal(game.outcome, 'nochute');
  assert.ok(game.landV > R.BREAK_MS);
});

test('opening low on a calm day lands softly near the flags', () => {
  const game = R.simulate(byId('first-flight'), { openAt: 25 });
  assert.equal(game.won, true);
  assert.ok(game.landV <= R.SAFE_MS);
  assert.ok(game.stars >= 2);
});

test('opening high in wind drifts into the trees', () => {
  const game = R.simulate(byId('breezy'), { chute: 60, openAt: 200 });
  assert.equal(game.won, false);
  assert.equal(game.outcome, 'trees');
});

test('tilting the rod into the wind moves the landing spot upwind', () => {
  const straight = R.simulate(byId('breezy'), { chute: 30, openAt: 80, tilt: 0 });
  const tilted = R.simulate(byId('breezy'), { chute: 30, openAt: 80, tilt: 10 });
  assert.ok(tilted.x < straight.x - 50);
  assert.equal(tilted.stars, 3);
});

test('the heavy egg lofter cracks under the small chute but not the 45 cm one', () => {
  const small = R.simulate(byId('egg-lofter'), { chute: 30, openAt: 60 });
  assert.equal(small.outcome, 'heavy');
  const mid = R.simulate(byId('egg-lofter'), { chute: 45, openAt: 40 });
  assert.equal(mid.won, true);
});

test('the small field can be won, and too much tilt lands in the pond', () => {
  const win = R.simulate(byId('small-field'), { chute: 30, tilt: 10, openAt: 40 });
  assert.equal(win.won, true);
  assert.equal(win.stars, 3);
  const pond = R.simulate(byId('small-field'), { chute: 30, tilt: 20 });
  assert.equal(pond.won, false);
});

test('the chute cannot open before ejection, and settings lock after launch', () => {
  const game = R.createGame(byId('breezy'));
  R.launch(game);
  assert.equal(R.openChute(game), false);
  R.setTilt(game, 20);
  assert.equal(game.tilt, 0);
});

test('time runs faster only once the chute is open and high', () => {
  const game = R.createGame(byId('breezy'));
  assert.equal(R.warpFor(game), 1);
  R.launch(game);
  while (game.phase !== 'falling') R.step(game, 1 / 60);
  R.openChute(game);
  for (let i = 0; i < 60; i++) R.step(game, 1 / 60);
  assert.equal(R.warpFor(game), R.WARP);
});
