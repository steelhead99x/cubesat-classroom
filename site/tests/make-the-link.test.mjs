// Game rules for /games/make-the-link/ (src/games/make-the-link/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/games/make-the-link/logic.mjs';

const run = (game, seconds, each) => {
  const dt = 1 / 20;
  for (let t = 0; t < seconds && !game.ended; t += dt) {
    if (each) each(game, t);
    G.step(game, {}, dt);
  }
  return game;
};

const track = (g) => { G.setAim(g, G.satAngle(g.phase)); };

test('free-space path loss matches the ITU classroom formula', () => {
  assert.equal(G.fsplDb(1000, 437).toFixed(2), (20 * Math.log10(1000) + 20 * Math.log10(437) + 32.45).toFixed(2));
  assert.ok(G.fsplDb(2000, 437) > G.fsplDb(500, 437));
});

test('range is farthest at the ends of the pass and closest in the middle', () => {
  const level = G.LEVELS[0];
  assert.equal(G.rangeKm(level, 0), level.farKm);
  assert.equal(G.rangeKm(level, 1), level.farKm);
  assert.ok(Math.abs(G.rangeKm(level, 0.5) - level.closeKm) < 1e-9);
  assert.ok(G.rangeKm(level, 0.25) > level.closeKm);
});

test('a louder transmitter or a higher-gain antenna raises received power', () => {
  const far = G.LEVELS[1].farKm;
  const quiet = G.receivedDbm(10, G.GT_DB, G.ANTENNAS.dipole.gr, far);
  const loud = G.receivedDbm(30, G.GT_DB, G.ANTENNAS.dipole.gr, far);
  const yagi = G.receivedDbm(10, G.GT_DB, G.ANTENNAS.yagi.gr, far);
  assert.ok(loud - quiet > 19 && loud - quiet < 21);
  assert.ok(yagi > quiet);
});

test('an overhead pass on 100 mW and Slow with a dipole catches the goal', () => {
  const game = G.createGame(G.LEVELS[0]);
  G.setPower(game, 20);
  G.setRate(game, 1200);
  run(game, G.PASS_S + 1, track);
  assert.equal(game.ended, true);
  assert.equal(game.won, true);
  assert.ok(game.packets >= G.LEVELS[0].packets);
});

test('a low pass on 10 mW Fast with a dipole misses the goal', () => {
  const game = G.createGame(G.LEVELS[1]);
  G.setPower(game, 10);
  G.setRate(game, 50000);
  run(game, G.PASS_S + 1, track);
  assert.equal(game.ended, true);
  assert.equal(game.won, false);
  assert.ok(game.packets < G.LEVELS[1].packets);
});

test('a locked antenna cannot be changed, and an unlocked one can', () => {
  const locked = G.createGame(G.LEVELS[0]);
  G.setAntenna(locked, 'yagi');
  assert.equal(locked.antenna, 'dipole');
  const open = G.createGame(G.LEVELS[2]);
  G.setAntenna(open, 'dish');
  assert.equal(open.antenna, 'dish');
});

test('Power care is lost if the transmitter stays on 1 W the whole pass', () => {
  const game = G.createGame(G.LEVELS[3]);
  G.setPower(game, 30);
  G.setRate(game, 1200);
  run(game, G.PASS_S + 1, track);
  assert.equal(game.ended, true);
  assert.ok(game.packets >= G.LEVELS[3].packets);
  assert.equal(game.won, false);
  assert.match(game.message, /average power/i);
});

test('Power care is won if you drop to 100 mW for most of the pass', () => {
  const game = G.createGame(G.LEVELS[3]);
  G.setRate(game, 1200);
  run(game, G.PASS_S + 1, g => {
    track(g);
    G.setPower(g, g.rangeKm > 1400 ? 20 : 10);
  });
  assert.equal(game.won, true);
  assert.ok(game.stars >= 1);
});

test('pointing loss is 0 on axis and 3 dB at the half-power beam edge', () => {
  assert.equal(G.pointingLossDb(0, 28), 0);
  assert.ok(Math.abs(G.pointingLossDb(14, 28) - 3) < 1e-9);
  assert.ok(G.pointingLossDb(28, 28) > G.pointingLossDb(14, 28));
});

test('a dish left aimed at the rise horizon misses a distant pass', () => {
  const game = G.createGame(G.LEVELS[2]);
  G.setAntenna(game, 'dish');
  G.setPower(game, 30);
  G.setRate(game, 1200);
  // aim stays at -90; the satellite walks out of the 12° dish beam
  run(game, G.PASS_S + 1);
  assert.equal(game.ended, true);
  assert.ok(game.packets < G.LEVELS[2].packets);
});

test('the satellite angle is -90° at rise, 0° overhead and 90° at set', () => {
  assert.equal(G.satAngle(0), -90);
  assert.equal(G.satAngle(0.5), 0);
  assert.equal(G.satAngle(1), 90);
});

test('pointer aim round-trips through the screen CTM within 0.1°', () => {
  // Screen CTMs for the 640 x 400 viewBox: a 360 px phone, a 1280 px desktop
  // letterboxed by preserveAspectRatio (xMidYMid meet), and a page scroll offset.
  const ctms = [
    { a: 360 / 640, b: 0, c: 0, d: 360 / 640, e: 0, f: 120 },
    { a: 0.9, b: 0, c: 0, d: 0.9, e: 352, f: 64 },
    { a: 1.5, b: 0, c: 0, d: 1.5, e: -12.5, f: -300 },
  ];
  for (const ctm of ctms) {
    const inv = G.invertMatrix(ctm);
    let worst = 0;
    for (let deg = -90; deg <= 90; deg += 0.5) {
      // Where the drawing puts this angle on screen ...
      const screen = G.applyMatrix(ctm, G.skyX(deg), 200);
      // ... and what aim a pointer at that spot asks for.
      const svgPt = G.applyMatrix(inv, screen.x, screen.y);
      const aim = G.aimFromSkyX(svgPt.x);
      worst = Math.max(worst, Math.abs(aim - deg));
      const g = G.createGame(G.LEVELS[0]);
      G.setAim(g, aim);
      assert.ok(Math.abs(g.aim - deg) < 0.1, `deg ${deg}: aim ${g.aim}`);
    }
    assert.ok(worst < 0.1, `worst ${worst}`);
  }
  // The old full-width mapping missed by up to 11.25° at the pass ends.
  const old = (x) => -90 + 180 * (x / 640);
  assert.ok(Math.abs(old(G.skyX(-90)) - -90) > 11);
});

test('game.ts aims through the inverse screen CTM and the drawing transform', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/games/make-the-link/game.ts', import.meta.url), 'utf8');
  const aim = src.slice(src.indexOf('function aimFromEvent'), src.indexOf('function juice'));
  assert.match(aim, /getScreenCTM\(\)/);
  assert.match(aim, /aimFromSkyX/);
  assert.doesNotMatch(aim, /getBoundingClientRect/);
  assert.match(src, /svg\.setPointerCapture\(ev\.pointerId\)/);
});

test('higher rates deliver more packets when all three rates have a link', () => {
  const counts = [1200, 9600, 50000].map(rate => {
    const game = G.createGame(G.LEVELS[2]);
    G.setPower(game, 30);
    G.setAntenna(game, 'dish');
    G.setRate(game, rate);
    run(game, G.PASS_S + 1, track);
    assert.equal(game.won, true);
    return game.packets;
  });
  assert.ok(counts[0] < counts[1]);
  assert.ok(counts[1] < counts[2]);
});

test('changing the bitrate clears time already spent on a partial packet', () => {
  const game = G.createGame(G.LEVELS[2]);
  G.setPower(game, 30);
  G.setAntenna(game, 'dish');
  G.setRate(game, 1200);
  run(game, 1, track);
  assert.equal(game.packets, 0);
  assert.ok(game.airS > G.RATES[50000].packetSeconds);
  G.setRate(game, 50000);
  assert.equal(game.airS, 0);
  G.step(game, {}, .05);
  assert.equal(game.packets, 0);
});
