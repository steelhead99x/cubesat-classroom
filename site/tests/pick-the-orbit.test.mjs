// Game rules for /games/pick-the-orbit/ (src/games/pick-the-orbit/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/games/pick-the-orbit/logic.mjs';

test('a 400 km circular orbit has a period near 92.5 minutes', () => {
  const minutes = G.periodMin(400);
  assert.ok(minutes > 92 && minutes < 93, minutes);
});

test('raising the altitude lengthens the period, cuts passes per day, and shrinks the eclipse fraction', () => {
  assert.ok(G.periodMin(800) > G.periodMin(400));
  assert.ok(G.passesPerDay(800) < G.passesPerDay(400));
  assert.ok(G.eclipseFraction(800) < G.eclipseFraction(400));
});

test('eclipse fraction at beta = 0 matches acos(sqrt(1-(Re/a)^2))/π', () => {
  const a = G.RE + 600;
  const expected = Math.acos(Math.sqrt(1 - (G.RE / a) ** 2)) / Math.PI;
  assert.ok(Math.abs(G.eclipseFraction(600) - expected) < 1e-12);
});

test('inclination does not change period, and max latitude follows the inclination', () => {
  const p = G.periodMin(500);
  const game = G.createGame(G.LEVELS[0]);
  G.setAlt(game, 500);
  G.setInc(game, 20);
  assert.equal(G.periodMin(game.altKm), p);
  assert.equal(G.maxLatitude(20), 20);
  assert.equal(G.maxLatitude(97), 83);
});

test('Frequent contact is won at 400 km and lost at 1200 km', () => {
  const low = G.createGame(G.LEVELS[0]);
  G.setAlt(low, 400);
  G.confirm(low);
  assert.equal(low.won, true);
  const high = G.createGame(G.LEVELS[0]);
  G.setAlt(high, 1200);
  G.confirm(high);
  assert.equal(high.won, false);
  assert.match(high.message, /passes/i);
});

test('See the poles needs a high inclination and a high enough altitude to shrink the eclipse', () => {
  const miss = G.createGame(G.LEVELS[1]);
  G.setAlt(miss, 400);
  G.setInc(miss, 90);
  G.confirm(miss);
  assert.equal(miss.won, false);
  const ok = G.createGame(G.LEVELS[1]);
  G.setAlt(ok, 800);
  G.setInc(ok, 90);
  G.confirm(ok);
  assert.equal(ok.won, true);
});

test('Meet the station fits an ISS-like 420 km, 51.6° orbit and rejects a polar high orbit', () => {
  const iss = G.createGame(G.LEVELS[2]);
  G.setAlt(iss, 420);
  G.setInc(iss, 51.6);
  G.confirm(iss);
  assert.equal(iss.won, true);
  assert.ok(iss.stars >= 1);
  const polar = G.createGame(G.LEVELS[2]);
  G.setAlt(polar, 800);
  G.setInc(polar, 90);
  G.confirm(polar);
  assert.equal(polar.won, false);
});

test('Power and coverage needs both mid-latitude coverage and a short enough eclipse', () => {
  const lowInc = G.createGame(G.LEVELS[3]);
  G.setAlt(lowInc, 700);
  G.setInc(lowInc, 20);
  G.confirm(lowInc);
  assert.equal(lowInc.won, false);
  const ok = G.createGame(G.LEVELS[3]);
  G.setAlt(ok, 700);
  G.setInc(ok, 51);
  G.confirm(ok);
  assert.equal(ok.won, true);
});
