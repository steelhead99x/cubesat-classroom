// Game rules for /games/read-the-beacon/. A compact 7-byte beacon frame and a
// desk-model CRC-8 check, so a class can talk about sync, sequence, flags and
// why a bad checksum means "do not trust this packet."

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

export function setNibble(bytes, nibbleIndex, value) {
  const out = Uint8Array.from(bytes);
  const i = nibbleIndex >> 1;
  if (i < 0 || i >= out.length) return out;
  const nibble = value & 0x0f;
  out[i] = nibbleIndex % 2 === 0 ? ((nibble << 4) | (out[i] & 0x0f)) : ((out[i] & 0xf0) | nibble);
  return out;
}

export const LEVELS = [
  {
    id: 'clean-copy',
    name: 'Clean copy',
    summary: 'Five clean frames in a row. Accept each one after you have read the temperature and voltage.',
    frames: 5,
    flip: 0,
    retran: 0,
    need: 5,
  },
  {
    id: 'bit-flip',
    name: 'A flipped bit',
    summary: 'Some frames have one bit flipped. The CRC will fail. Use a retransmit to get a clean copy.',
    frames: 6,
    flip: 3,
    retran: 3,
    need: 6,
  },
  {
    id: 'nibble-repair',
    name: 'Repair a nibble',
    summary: 'You only get one retransmit. Fix the other bad frames by correcting a hex nibble until the CRC passes.',
    frames: 6,
    flip: 3,
    retran: 1,
    need: 6,
  },
  {
    id: 'noisy-pass',
    name: 'A noisy pass',
    summary: 'A longer, noisier pass. Accept every good frame, and spend your two retransmits carefully.',
    frames: 8,
    flip: 5,
    retran: 2,
    need: 7,
  },
  {
    id: 'last-downlink', name: 'Last downlink',
    summary: 'Recover nine of ten frames before contact ends. Six are damaged and you can request only one repeat.',
    frames: 10, flip: 6, retran: 1, need: 9,
  },
];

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
  // Flip one data bit, never the CRC itself, so a nibble repair or a retransmit can fix it.
  const byteIndex = 1 + Math.floor(rng() * 5);
  const bit = Math.floor(rng() * 8);
  return { bytes: flipBit(clean, byteIndex, bit), byteIndex, bit };
}

export function createGame(level, seed = 1) {
  const rng = mulberry((seed ^ 0x9e3779b9) >>> 0);
  const source = [];
  for (let seq = 0; seq < level.frames; seq++) {
    const clean = makeClean({ seq, rng });
    const shouldFlip = seq < level.flip;
    const hit = shouldFlip ? corrupt(clean, rng) : { bytes: Uint8Array.from(clean), byteIndex: -1, bit: -1 };
    source.push({ clean, heard: Uint8Array.from(hit.bytes), flipByte: hit.byteIndex, flipBit: hit.bit });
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
    stars: 0,
  };
}

export function currentDecode(game) {
  return decodeFrame(game.current);
}

export function accept(game) {
  if (game.ended) return game;
  const read = decodeFrame(game.current);
  if (!read.ok) {
    game.rejected += 1;
    return game;
  }
  game.accepted.push(read);
  advance(game);
  return game;
}

export function retransmit(game) {
  if (game.ended || game.retranLeft <= 0) return game;
  game.retranLeft -= 1;
  game.current = Uint8Array.from(game.source[game.index].clean);
  return game;
}

export function repairNibble(game, nibbleIndex, value) {
  if (game.ended) return game;
  game.current = setNibble(game.current, nibbleIndex, value);
  return game;
}

function advance(game) {
  if (game.index + 1 >= game.level.frames) {
    finish(game);
    return;
  }
  game.index += 1;
  game.current = Uint8Array.from(game.source[game.index].heard);
}

export function skipFrame(game) {
  if (game.ended) return game;
  advance(game);
  return game;
}

function finish(game) {
  game.ended = true;
  const need = game.level.need;
  game.won = game.accepted.length >= need;
  if (game.won) {
    const extra = game.accepted.length - need;
    const leftover = game.retranLeft;
    game.stars = leftover >= 1 && extra >= 0 && game.rejected === 0 ? 3 : extra >= 0 && game.rejected <= 1 ? 2 : 1;
    if (game.accepted.length === game.level.frames && game.rejected === 0) game.stars = 3;
    game.message = `You accepted ${game.accepted.length} good frames of ${game.level.frames}.`;
  } else {
    game.message = `You needed ${need} good frames, and accepted ${game.accepted.length}. Use a retransmit or repair a nibble when the CRC fails.`;
  }
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
