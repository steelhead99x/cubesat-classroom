// Game rules for /games/read-the-beacon/. A real-time downlink pass:
// 7-byte classroom frames stream in, some with a flipped bit. Keep a frame
// only when you trust it. Drop it when the CRC should fail. A wrong call,
// or letting the window close, costs you the pass.
//
// The CRC-8/SMBUS check (polynomial 0x07, init 0, no final XOR) is a desk
// model. Flight amateur frames on AX.25 use a 16-bit FCS (AX.25 2.2 §4.4.2;
// the same CRC-CCITT as ISO/IEC 3309). Timing is slowed so a person can
// judge a frame; a real 1200 bit/s BPSK beacon (FUNcube-1 / AO-73 on
// 145.935 MHz, AMSAT-UK) would deliver these 56 bits in about 47 ms.

export const SYNC = 0xa5;
export const FRAME_LEN = 7;
export const FLAG = { eclipse: 1, safeMode: 2, radio: 4, photo: 8 };

/** CRC-8/SMBUS: polynomial 0x07, initial value 0, no final XOR. */
export function crc8(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b & 0xff;
    for (let i = 0; i < 8; i++) crc = (crc & 0x80) ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

export function encodeFrame({ seq, tempC, voltsTenth, flags, extra = 0 }) {
  const temp = tempC & 0xff;
  const body = [SYNC, seq & 0xff, temp, voltsTenth & 0xff, flags & 0xff, extra & 0xff];
  return Uint8Array.from([...body, crc8(body)]);
}

export function i8(value) {
  const v = value & 0xff;
  return v > 127 ? v - 256 : v;
}

export function decodeFrame(bytes) {
  const data = [...bytes];
  if (data.length !== FRAME_LEN) return { ok: false, reason: 'length', bytes: data };
  if (data[0] !== SYNC) return { ok: false, reason: 'sync', bytes: data };
  const expect = crc8(data.slice(0, 6));
  if (expect !== data[6]) return { ok: false, reason: 'crc', bytes: data, expect };
  return {
    ok: true,
    reason: '',
    bytes: data,
    seq: data[1],
    tempC: i8(data[2]),
    volts: data[3] / 10,
    flags: {
      eclipse: !!(data[4] & FLAG.eclipse),
      safeMode: !!(data[4] & FLAG.safeMode),
      radio: !!(data[4] & FLAG.radio),
      photo: !!(data[4] & FLAG.photo),
    },
    extra: data[5],
    crc: data[6],
  };
}

export function flipBit(bytes, byteIndex, bit) {
  const out = Uint8Array.from(bytes);
  if (byteIndex < 0 || byteIndex >= out.length || bit < 0 || bit > 7) return out;
  out[byteIndex] ^= 1 << bit;
  return out;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeClean({ seq, rng }) {
  const tempC = Math.floor(-15 + rng() * 40);
  const voltsTenth = 33 + Math.floor(rng() * 12);
  let flags = 0;
  if (rng() < 0.35) flags |= FLAG.eclipse;
  if (rng() < 0.15) flags |= FLAG.safeMode;
  if (rng() < 0.4) flags |= FLAG.radio;
  if (rng() < 0.2) flags |= FLAG.photo;
  return encodeFrame({ seq, tempC, voltsTenth, flags, extra: Math.floor(rng() * 200) });
}

function corrupt(clean, rng) {
  // Flip one data bit, never the CRC itself.
  const byteIndex = 1 + Math.floor(rng() * 5);
  const bit = Math.floor(rng() * 8);
  return { bytes: flipBit(clean, byteIndex, bit), byteIndex, bit };
}

/** Passes get shorter, noisier and stingier with repeats. showCrc fades out so you have to judge the bits. */
export const LEVELS = [
  {
    id: 'first-lock',
    name: 'First lock',
    summary: 'A clean 1200 bit/s-style pass, slowed so you can see each frame. Keep the good ones. Drop the two that fail the CRC.',
    frames: 8,
    flip: 2,
    retran: 2,
    need: 6,
    windowMs: 2800,
    gapMs: 350,
    showCrc: true,
    noise: 0,
  },
  {
    id: 'bit-flip',
    name: 'Flipped bits',
    summary: 'Four frames arrive with one bit flipped. The CRC will fail. Spend repeats only when you are unsure.',
    frames: 10,
    flip: 4,
    retran: 2,
    need: 8,
    windowMs: 2200,
    gapMs: 280,
    showCrc: true,
    noise: 0.08,
  },
  {
    id: 'weak-snr',
    name: 'Weak signal',
    summary: 'The beacon is down in the noise. The CRC hint is gone. Judge each frame before the window closes.',
    frames: 10,
    flip: 5,
    retran: 2,
    need: 7,
    windowMs: 1800,
    gapMs: 220,
    showCrc: false,
    noise: 0.18,
  },
  {
    id: 'short-pass',
    name: 'Short pass',
    summary: 'A low, fast pass. Ten frames, tight windows, one repeat. Recover eight good copies before loss of signal.',
    frames: 10,
    flip: 5,
    retran: 1,
    need: 8,
    windowMs: 1400,
    gapMs: 160,
    showCrc: false,
    noise: 0.22,
  },
  {
    id: 'last-downlink',
    name: 'Last downlink',
    summary: 'Twelve frames, six damaged, one repeat, no hint. Miss two good frames or keep two bad ones and the log is ruined.',
    frames: 12,
    flip: 6,
    retran: 1,
    need: 9,
    windowMs: 1200,
    gapMs: 120,
    showCrc: false,
    noise: 0.3,
  },
];

export function createGame(level, seed = 1) {
  const rng = mulberry((seed ^ 0x9e3779b9) >>> 0);
  const source = [];
  let t = 0;
  for (let seq = 0; seq < level.frames; seq++) {
    const clean = makeClean({ seq, rng });
    const shouldFlip = seq < level.flip;
    const hit = shouldFlip ? corrupt(clean, rng) : { bytes: Uint8Array.from(clean), byteIndex: -1, bit: -1 };
    const arriveAt = t;
    const deadline = t + level.windowMs;
    source.push({
      clean,
      heard: Uint8Array.from(hit.bytes),
      flipByte: hit.byteIndex,
      flipBit: hit.bit,
      arriveAt,
      deadline,
      call: null, // 'keep' | 'drop' | 'miss' | 'repeat-keep' later stored as keep after fix
    });
    t = deadline + level.gapMs;
  }
  return {
    level,
    seed,
    t: 0,
    ended: false,
    won: false,
    message: '',
    index: 0,
    source,
    current: Uint8Array.from(source[0].heard),
    retranLeft: level.retran,
    accepted: [],
    rejected: 0,
    droppedGood: 0,
    missed: 0,
    combo: 0,
    maxCombo: 0,
    score: 0,
    flashes: [], // { kind, seq, at } for juice; trimmed by the drawer
    stars: 0,
    passMs: t - level.gapMs,
  };
}

export function currentIndex(game) {
  if (game.ended) return -1;
  for (let i = 0; i < game.source.length; i++) {
    const f = game.source[i];
    if (f.call == null && game.t >= f.arriveAt && game.t <= f.deadline) return i;
  }
  return -1;
}

export function currentFrame(game) {
  const i = currentIndex(game);
  return i < 0 ? null : game.source[i];
}

export function currentDecode(game) {
  const f = currentFrame(game);
  if (!f) return decodeFrame(game.current);
  return decodeFrame(f.heard);
}

function resolve(game, call) {
  if (game.ended) return game;
  const i = currentIndex(game);
  if (i < 0) return game;
  const frame = game.source[i];
  const read = decodeFrame(frame.heard);
  const correct = (call === 'keep' && read.ok) || (call === 'drop' && !read.ok);
  frame.call = call;
  game.index = i;
  game.current = Uint8Array.from(frame.heard);
  if (call === 'keep' && read.ok) {
    game.accepted.push(read);
    game.combo += 1;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    game.score += 100 + Math.min(5, game.combo - 1) * 20;
    game.flashes.push({ kind: 'keep', seq: i, at: game.t, ok: true });
  } else if (call === 'drop' && !read.ok) {
    game.combo += 1;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    game.score += 150 + Math.min(5, game.combo - 1) * 20;
    game.flashes.push({ kind: 'drop', seq: i, at: game.t, ok: true });
  } else if (call === 'keep' && !read.ok) {
    game.rejected += 1;
    game.combo = 0;
    game.score = Math.max(0, game.score - 80);
    game.flashes.push({ kind: 'keep', seq: i, at: game.t, ok: false });
  } else if (call === 'drop' && read.ok) {
    game.droppedGood += 1;
    game.combo = 0;
    game.score = Math.max(0, game.score - 60);
    game.flashes.push({ kind: 'drop', seq: i, at: game.t, ok: false });
  }
  maybeFinish(game);
  return game;
}

export function keep(game) { return resolve(game, 'keep'); }
export function drop(game) { return resolve(game, 'drop'); }

/** Spend one repeat: replace the current heard frame with the clean copy and briefly extend the window. */
export function retransmit(game) {
  if (game.ended || game.retranLeft <= 0) return game;
  const i = currentIndex(game);
  if (i < 0) return game;
  const frame = game.source[i];
  if (decodeFrame(frame.heard).ok) return game; // don't waste a repeat on a clean frame
  game.retranLeft -= 1;
  frame.heard = Uint8Array.from(frame.clean);
  frame.deadline = Math.max(frame.deadline, game.t + Math.min(900, game.level.windowMs * 0.6));
  game.current = Uint8Array.from(frame.heard);
  game.score = Math.max(0, game.score - 15);
  game.flashes.push({ kind: 'repeat', seq: i, at: game.t, ok: true });
  return game;
}

export function tick(game, dtMs) {
  if (game.ended) return game;
  const dt = Math.max(0, dtMs);
  game.t += dt;
  for (const frame of game.source) {
    if (frame.call == null && game.t > frame.deadline) {
      frame.call = 'miss';
      game.missed += 1;
      game.combo = 0;
      game.score = Math.max(0, game.score - 40);
      game.flashes.push({ kind: 'miss', seq: frame.clean[1], at: game.t, ok: false });
    }
  }
  const i = currentIndex(game);
  if (i >= 0) {
    game.index = i;
    game.current = Uint8Array.from(game.source[i].heard);
  }
  maybeFinish(game);
  return game;
}

function maybeFinish(game) {
  if (game.ended) return;
  const allCalled = game.source.every(f => f.call != null);
  const pastEnd = game.t >= game.passMs && allCalled;
  if (!allCalled && !pastEnd) return;
  if (!allCalled) return;
  finish(game);
}

function finish(game) {
  game.ended = true;
  const need = game.level.need;
  const good = game.accepted.length;
  game.won = good >= need && game.rejected <= 1;
  const accuracy = (good + game.source.filter(f => f.call === 'drop' && !decodeFrame(f.heard).ok).length) / game.level.frames;
  if (game.won) {
    let stars = 1;
    if (accuracy >= 0.8 && game.rejected === 0) stars = 2;
    if (accuracy >= 0.95 && game.rejected === 0 && game.missed === 0 && game.maxCombo >= 4) stars = 3;
    if (good === game.level.frames && game.rejected === 0 && game.droppedGood === 0 && game.missed === 0) stars = 3;
    game.stars = stars;
    game.score += stars * 50 + game.retranLeft * 25;
    game.message = `${good} good frames in the log, ${game.rejected} bad kept, ${game.droppedGood} good dropped, ${game.missed} missed.`;
  } else {
    game.stars = 0;
    game.message = `You needed ${need} good frames in the log. You kept ${good}, let ${game.missed} time out, and trusted ${game.rejected} that failed the CRC.`;
  }
}

export function windowProgress(game) {
  const f = currentFrame(game);
  if (!f) return 0;
  const span = f.deadline - f.arriveAt;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (game.t - f.arriveAt) / span));
}

export function passProgress(game) {
  if (game.passMs <= 0) return 1;
  return Math.max(0, Math.min(1, game.t / game.passMs));
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}

// Back-compat aliases used by older call sites / docs examples.
export const accept = keep;
export const skipFrame = drop;
