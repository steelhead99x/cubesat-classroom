// Game rules for /games/read-the-beacon/ (src/games/read-the-beacon/logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/games/read-the-beacon/logic.mjs';

test('CRC-8/SMBUS of the digits 1 to 9 is 0xf4', () => {
  const bytes = [...'123456789'].map(ch => ch.charCodeAt(0));
  assert.equal(G.crc8(bytes), 0xf4);
});

test('a frame encodes and decodes with a matching CRC, including a negative temperature', () => {
  const frame = G.encodeFrame({ seq: 7, tempC: -12, voltsTenth: 41, flags: G.FLAG.eclipse | G.FLAG.radio, extra: 9 });
  const read = G.decodeFrame(frame);
  assert.equal(read.ok, true);
  assert.equal(read.seq, 7);
  assert.equal(read.tempC, -12);
  assert.equal(read.volts, 4.1);
  assert.equal(read.flags.eclipse, true);
  assert.equal(read.flags.radio, true);
  assert.equal(read.flags.safeMode, false);
});

test('flipping one data bit fails the CRC, and flipping it back restores the frame', () => {
  const clean = G.encodeFrame({ seq: 1, tempC: 20, voltsTenth: 40, flags: 0, extra: 0 });
  const bad = G.flipBit(clean, 2, 3);
  assert.equal(G.decodeFrame(bad).ok, false);
  assert.equal(G.decodeFrame(bad).reason, 'crc');
  assert.equal(G.decodeFrame(G.flipBit(bad, 2, 3)).ok, true);
});

test('repairing the damaged nibble restores a flipped high nibble', () => {
  const clean = G.encodeFrame({ seq: 3, tempC: 10, voltsTenth: 38, flags: 0, extra: 0 });
  const bad = G.flipBit(clean, 3, 5); // bit 5 is in the high nibble of byte 3
  assert.equal(G.decodeFrame(bad).ok, false);
  const high = clean[3] >> 4;
  const fixed = G.setNibble(bad, 6, high); // nibble index 6 is the high nibble of byte 3
  assert.deepEqual([...fixed], [...clean]);
  assert.equal(G.decodeFrame(fixed).ok, true);
});

test('a clean pass is won by accepting every frame and refusing a bad CRC', () => {
  const game = G.createGame(G.LEVELS[0], 11);
  assert.equal(game.source.length, 5);
  for (let i = 0; i < 5; i++) {
    const before = game.accepted.length;
    G.accept(game);
    assert.equal(game.accepted.length, before + 1);
  }
  assert.equal(game.ended, true);
  assert.equal(game.won, true);
  assert.ok(game.stars >= 1);
});

test('accepting a flipped frame does not count, and a retransmit makes it acceptable', () => {
  const game = G.createGame(G.LEVELS[1], 3);
  const firstBad = game.source.findIndex(s => G.decodeFrame(s.heard).ok === false);
  assert.ok(firstBad >= 0);
  while (game.index < firstBad) G.accept(game);
  assert.equal(G.currentDecode(game).ok, false);
  const before = game.accepted.length;
  G.accept(game);
  assert.equal(game.accepted.length, before);
  assert.equal(game.rejected, 1);
  G.retransmit(game);
  assert.equal(G.currentDecode(game).ok, true);
  G.accept(game);
  assert.equal(game.accepted.length, before + 1);
});

test('retransmits run out, and a nibble repair can still fix the frame', () => {
  const game = G.createGame(G.LEVELS[2], 5);
  // Spend the single retransmit on the first bad frame, then repair the next.
  let repaired = false;
  while (!game.ended) {
    const read = G.currentDecode(game);
    if (read.ok) {
      G.accept(game);
      continue;
    }
    if (game.retranLeft > 0) {
      G.retransmit(game);
      continue;
    }
    const src = game.source[game.index];
    const nibble = src.flipByte * 2 + (src.flipBit >= 4 ? 0 : 1);
    const value = (src.clean[src.flipByte] >> (src.flipBit >= 4 ? 4 : 0)) & 0x0f;
    G.repairNibble(game, nibble, value);
    assert.equal(G.currentDecode(game).ok, true);
    repaired = true;
    G.accept(game);
  }
  assert.equal(repaired, true);
  assert.equal(game.won, true);
});

test('skipping every flipped frame on a noisy pass misses the goal', () => {
  const game = G.createGame(G.LEVELS[3], 9);
  while (!game.ended) {
    if (G.currentDecode(game).ok) G.accept(game);
    else G.skipFrame(game);
  }
  assert.equal(game.won, false);
  assert.ok(game.accepted.length < G.LEVELS[3].need);
});
