import assert from 'node:assert/strict';
import test from 'node:test';
import * as G from '../src/games/pick-the-orbit/logic.mjs';

test('period, eclipse and pass count at 400 km match the vis-viva desk model', () => {
  // a = 6371+400 = 6771 km; T = 2π√(a³/μ) ≈ 92.56 min; ~15.56 orbits/day.
  const t = G.periodMin(400);
  assert.ok(Math.abs(t - 92.56) < 0.15, `period ${t}`);
  assert.ok(G.passesPerDay(400) > 15.4 && G.passesPerDay(400) < 15.8);
  const ecl = G.eclipseFraction(400);
  assert.ok(ecl > 0.35 && ecl < 0.40, `eclipse ${ecl}`);
  assert.ok(G.eclipseFraction(800) < G.eclipseFraction(400));
  assert.equal(G.maxLatitude(51.64), 51.64);
  assert.equal(G.maxLatitude(98.2), 81.8);
});

test('a 50° orbit cannot fly Ny-Ålesund, and a 90° orbit can', () => {
  const level = G.LEVELS[0];
  const low = G.evaluate(level, 500, 50, 0);
  assert.equal(low.ok, false);
  assert.ok(low.hits[0].passes === 0);
  const polar = G.evaluate(level, 500, 90, 20);
  assert.equal(polar.ok, true);
  assert.ok(polar.hits[0].passes >= 1);
});

test('an ISS-like orbit at 410 km and 51.6° fits Meet the station', () => {
  const level = G.LEVELS[2];
  assert.ok(Math.abs(G.periodMin(410) - 92.6) < 2);
  const fit = G.evaluate(level, 410, 51.64, 40);
  assert.equal(fit.ok, true, fit.reasons.join(' '));
  const missInc = G.evaluate(level, 410, 30, 40);
  assert.equal(missInc.ok, false);
});

test('a Landsat-8-like 705 km, 98.2° orbit fits the sun-sync survey', () => {
  // NASA Landsat 8: 705 km, 98.2°. Period should be near 98.8 min.
  const t = G.periodMin(705);
  assert.ok(Math.abs(t - 98.8) < 0.4, `period ${t}`);
  const fit = G.evaluate(G.LEVELS[4], 705, 98.2, 10);
  assert.equal(fit.ok, true, fit.reasons.join(' '));
  const tooLow = G.evaluate(G.LEVELS[4], 400, 98.2, 10);
  assert.equal(tooLow.ok, false);
});

test('launching a bad plan loses, and a good plan scores stars; a late window auto-launches', () => {
  const miss = G.createGame(G.LEVELS[0], 1);
  G.setInc(miss, 40);
  G.launch(miss);
  assert.equal(miss.ended, true);
  assert.equal(miss.won, false);
  assert.equal(G.starsFor(miss), 0);

  const win = G.createGame(G.LEVELS[0], 2);
  G.setInc(win, 90);
  G.setAlt(win, 550);
  G.launch(win);
  assert.equal(win.won, true);
  assert.ok(G.starsFor(win) >= 2);
  assert.ok(win.score >= 200);

  const timed = G.createGame(G.LEVELS[2], 3);
  assert.ok(timed.level.windowMs > 0);
  G.setAlt(timed, 410);
  G.setInc(timed, 51.64);
  G.tick(timed, timed.level.windowMs + 10);
  assert.equal(timed.launched, true);
  assert.equal(timed.ended, true);
  assert.equal(timed.won, true);
});

test('after launch the altitude and inclination are frozen', () => {
  const game = G.createGame(G.LEVELS[1], 4);
  G.setAlt(game, 400);
  G.setInc(game, 80);
  G.launch(game);
  G.setAlt(game, 900);
  G.setInc(game, 10);
  assert.equal(game.altKm, 400);
  assert.equal(game.incDeg, 80);
});
