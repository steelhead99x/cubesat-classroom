import assert from 'node:assert/strict';
import test from 'node:test';
import * as G from '../src/games/read-the-beacon/logic.mjs';

test('crc8 of a known six-byte body is stable, and a flipped bit fails the check', () => {
  const frame = G.encodeFrame({ seq: 3, tempC: 10, voltsTenth: 38, flags: G.FLAG.radio, extra: 4 });
  assert.equal(frame.length, G.FRAME_LEN);
  assert.equal(frame[0], G.SYNC);
  assert.equal(G.crc8(frame.subarray(0, 6)), frame[6]);
  const ok = G.decodeFrame(frame);
  assert.equal(ok.ok, true);
  assert.equal(ok.seq, 3);
  assert.equal(ok.tempC, 10);
  assert.equal(ok.volts, 3.8);
  assert.equal(ok.flags.radio, true);
  const broken = G.flipBit(frame, 2, 0);
  const bad = G.decodeFrame(broken);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'crc');
});

test('a short pass starts with a live frame in the first tick, and keeping a clean one scores', () => {
  const game = G.createGame(G.LEVELS[0], 1);
  G.tick(game, 10);
  const first = G.currentFrame(game);
  assert.ok(first);
  const read = G.currentDecode(game);
  if (read.ok) {
    G.keep(game);
    assert.equal(game.accepted.length, 1);
    assert.ok(game.score >= 100);
    assert.equal(game.combo, 1);
  } else {
    G.drop(game);
    assert.equal(game.accepted.length, 0);
    assert.ok(game.score >= 150);
  }
  assert.equal(first.call === 'keep' || first.call === 'drop', true);
});

test('keeping a flipped frame is a strike; a retransmit then a keep recovers it', () => {
  const game = G.createGame(G.LEVELS[1], 3);
  const firstBad = game.source.findIndex(s => G.decodeFrame(s.heard).ok === false);
  assert.ok(firstBad >= 0);
  G.tick(game, game.source[firstBad].arriveAt + 5);
  assert.equal(G.currentIndex(game), firstBad);
  assert.equal(G.currentDecode(game).ok, false);
  const retran = game.retranLeft;
  G.keep(game);
  assert.equal(game.rejected, 1);
  assert.equal(game.combo, 0);
  // window already closed for that frame; next bad one gets the repeat
  const nextBad = game.source.findIndex((s, i) => i > firstBad && G.decodeFrame(s.heard).ok === false);
  G.tick(game, game.source[nextBad].arriveAt - game.t + 5);
  assert.equal(G.currentDecode(game).ok, false);
  G.retransmit(game);
  assert.equal(game.retranLeft, retran - 1);
  assert.equal(G.currentDecode(game).ok, true);
  const before = game.accepted.length;
  G.keep(game);
  assert.equal(game.accepted.length, before + 1);
});

test('dropping a good frame and missing a window both hurt the log', () => {
  const game = G.createGame(G.LEVELS[0], 2);
  // find first clean frame
  const good = game.source.findIndex(s => G.decodeFrame(s.heard).ok === true);
  G.tick(game, game.source[good].arriveAt + 5);
  G.drop(game);
  assert.equal(game.droppedGood, 1);
  const later = game.source.findIndex((s, i) => i > good && s.call == null);
  G.tick(game, game.source[later].deadline - game.t + 20);
  assert.equal(game.source[later].call, 'miss');
  assert.ok(game.missed >= 1);
});

test('a perfect first-lock pass wins three stars, and skipping every damaged frame on last downlink loses', () => {
  const perfect = G.createGame(G.LEVELS[0], 7);
  while (!perfect.ended) {
    G.tick(perfect, 5);
    const f = G.currentFrame(perfect);
    if (!f) {
      G.tick(perfect, 50);
      continue;
    }
    if (G.decodeFrame(f.heard).ok) G.keep(perfect);
    else G.drop(perfect);
  }
  assert.equal(perfect.won, true);
  assert.equal(perfect.rejected, 0);
  assert.equal(perfect.droppedGood, 0);
  assert.equal(perfect.missed, 0);
  assert.equal(G.starsFor(perfect), 3);
  assert.ok(perfect.score >= 800);

  const rush = G.createGame(G.LEVELS[4], 11);
  while (!rush.ended) {
    G.tick(rush, 5);
    const f = G.currentFrame(rush);
    if (!f) {
      G.tick(rush, 40);
      continue;
    }
    // Only keep obvious clean frames; never drop, never repeat — not enough for the need.
    if (G.decodeFrame(f.heard).ok) G.keep(rush);
    else G.tick(rush, f.deadline - rush.t + 1);
  }
  assert.equal(rush.won, false);
  assert.ok(rush.accepted.length < G.LEVELS[4].need);
  assert.equal(G.starsFor(rush), 0);
});

test('levels get shorter windows and hide the CRC hint on later passes', () => {
  assert.ok(G.LEVELS[0].windowMs > G.LEVELS[2].windowMs);
  assert.ok(G.LEVELS[2].windowMs > G.LEVELS[4].windowMs);
  assert.equal(G.LEVELS[0].showCrc, true);
  assert.equal(G.LEVELS[4].showCrc, false);
  assert.ok(G.LEVELS[4].flip >= 6);
  assert.equal(G.LEVELS[4].retran, 1);
});

test('letting the whole pass time out without a call finishes as a loss', () => {
  const game = G.createGame(G.LEVELS[0], 1);
  G.tick(game, game.passMs + 2000);
  assert.equal(game.ended, true);
  assert.equal(game.won, false);
  assert.equal(game.missed, G.LEVELS[0].frames);
  assert.equal(game.accepted.length, 0);
});

test('every pass can meet its target by keeping valid frames and using its repeats', () => {
  for (const level of G.LEVELS) {
    const game = G.createGame(level, 7);
    for (const frame of game.source) {
      G.tick(game, frame.arriveAt - game.t);
      const heard = G.currentFrame(game).heard;
      if (!G.decodeFrame(heard).ok && game.retranLeft) G.retransmit(game);
      if (G.currentDecode(game).ok) G.keep(game); else G.drop(game);
    }
    assert.equal(game.won, true, level.name);
    assert.equal(G.starsFor(game), 3, level.name);
  }
});
