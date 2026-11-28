// Game rules for /games/hold-the-point/ (src/games/hold-the-point/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/games/hold-the-point/logic.mjs';

const run = (game, seconds, each) => {
  const dt = 1 / 40;
  for (let t = 0; t < seconds && !game.ended; t += dt) {
    if (each) each(game, t);
    G.step(game, {}, dt);
  }
  return game;
};

test('with no torque and no disturbance, a still CubeSat stays still', () => {
  const game = G.createGame({ ...G.LEVELS[0], startDeg: 0, startRate: 0, distNm: 0, duration: 5, contactEnd: 5, holdS: 5 });
  run(game, 5.1);
  assert.ok(Math.abs(game.thetaDeg) < 1e-6);
  assert.ok(Math.abs(game.h) < 1e-9);
});

test('a constant disturbance without torque grows the pointing error', () => {
  const game = G.createGame({ ...G.LEVELS[1], startDeg: 0, startRate: 0, distNm: 0.0001, distPeriod: 12, duration: 6, contactEnd: 6, holdS: 99 });
  run(game, 6.1);
  assert.ok(game.peakAbs > 2);
});

test('torque opposite a positive error reduces it', () => {
  const game = G.createGame({ ...G.LEVELS[0], startDeg: 15, startRate: 0, distNm: 0, duration: 4, contactEnd: 4, holdS: 99 });
  G.setCommand(game, 1); // positive torque on the wheel, negative on the body
  run(game, 2);
  assert.ok(game.thetaDeg < 15);
  assert.ok(game.h > 0);
});

test('the wheel saturates and then ignores more torque in that direction', () => {
  const game = G.createGame({ ...G.LEVELS[3], startDeg: 0, startRate: 0, distNm: 0, duration: 30, contactEnd: 30, holdS: 99 });
  G.setCommand(game, 1);
  run(game, 20);
  assert.equal(game.saturated, true);
  assert.ok(Math.abs(game.h) >= G.H_MAX * 0.98);
  const h = game.h;
  const theta = game.thetaDeg;
  G.setCommand(game, 1);
  G.step(game, {}, 0.2);
  assert.ok(Math.abs(game.h - h) < 1e-9);
  // No more wheel torque, so rate stays (near) constant
  assert.ok(Math.abs(game.thetaDeg - theta) > 0);
});

test('Settle is won by driving the error in and then coasting', () => {
  const game = G.createGame(G.LEVELS[0]);
  run(game, G.LEVELS[0].duration + 1, g => {
    if (g.thetaDeg > 2) G.setCommand(g, 1);
    else if (g.thetaDeg < -2) G.setCommand(g, -1);
    else if (g.omegaDegS > 1) G.setCommand(g, 1);
    else if (g.omegaDegS < -1) G.setCommand(g, -1);
    else G.setCommand(g, 0);
  });
  assert.equal(game.ended, true);
  assert.equal(game.won, true);
  assert.ok(game.stars >= 1);
  assert.ok(game.holdS >= G.LEVELS[0].holdS);
});

test('leaving the wheel idle on a strong disturbance misses the hold time', () => {
  const game = G.createGame(G.LEVELS[3]);
  run(game, G.LEVELS[3].duration + 1);
  assert.equal(game.ended, true);
  assert.equal(game.won, false);
  assert.ok(game.holdS < G.LEVELS[3].holdS);
});

test('a fractional command applies a fraction of the wheel torque', () => {
  const full = G.createGame({ ...G.LEVELS[0], startDeg: 0, startRate: 0, distNm: 0, duration: 2, contactEnd: 2, holdS: 99 });
  const half = G.createGame({ ...G.LEVELS[0], startDeg: 0, startRate: 0, distNm: 0, duration: 2, contactEnd: 2, holdS: 99 });
  G.setCommand(full, 1);
  G.setCommand(half, 0.5);
  G.step(full, {}, 0.2);
  G.step(half, {}, 0.2);
  assert.ok(Math.abs(half.h - full.h * 0.5) < 1e-9);
});
