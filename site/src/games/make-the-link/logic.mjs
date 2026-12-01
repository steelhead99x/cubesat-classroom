// Game rules for /games/make-the-link/. A sped-up UHF pass with a desk-model
// link budget: free-space path loss, transmit power, antenna gain and bitrate.

export const FREQ_MHZ = 437;
export const GT_DB = 2;
export const PASS_S = 50;
export const PACKET_S = 1.2;
export const EXTRA_LOSS_DB = 2;

export const POWERS = {
  10: { label: '10 mW', dbm: 10, hint: 'A very low 1U transmitter. Works when the satellite is close.' },
  20: { label: '100 mW', dbm: 20, hint: 'A typical classroom CubeSat downlink.' },
  30: { label: '1 W', dbm: 30, hint: 'The loudest setting in this game. Use it only when you need it.' },
};

export const RATES = {
  1200: { label: 'Slow', requiredSnr: 6, packetSeconds: 1.8, hint: 'Gets through when the satellite is far, but each packet takes longer.' },
  9600: { label: 'Middle', requiredSnr: 10, packetSeconds: PACKET_S, hint: 'A balanced classroom rate.' },
  50000: { label: 'Fast', requiredSnr: 14, packetSeconds: 0.72, hint: 'Moves more data when the satellite is close.' },
};

export const ANTENNAS = {
  dipole: { label: 'Dipole', gr: 2.15, beamDeg: 80, hint: 'A half-wave dipole, 2.15 dBi, with a wide sky. Easy to keep on the satellite, weak at long range.' },
  yagi: { label: 'Yagi', gr: 10, beamDeg: 28, hint: 'A classroom Yagi, about 10 dBi. More gain if you can track inside a 28° beam.' },
  dish: { label: 'Dish', gr: 16, beamDeg: 12, hint: 'A high-gain dish, about 16 dBi, with a 12° beam. You have to stay on the satellite.' },
};

/** Satellite along-track angle in degrees: rises at -90°, overhead at 0°, sets at +90°. */
export function satAngle(phase) {
  return -90 + 180 * phase;
}

/** Off-boresight loss in dB. 3 dB at the half-power beamwidth edge, capped at 40 dB. */
export function pointingLossDb(offDeg, beamDeg) {
  const half = Math.max(beamDeg, 0.1) / 2;
  const x = Math.abs(offDeg) / half;
  return Math.min(40, 3 * x * x);
}

export function slewAim(game, dir, dt, rateDegS = 70) {
  if (game.ended) return game;
  const next = game.aim + Math.max(-1, Math.min(1, dir)) * rateDegS * dt;
  game.aim = Math.max(-100, Math.min(100, next));
  return game;
}

export function setAim(game, deg) {
  if (game.ended) return game;
  game.aim = Math.max(-100, Math.min(100, deg));
  return game;
}

// The pass is drawn from SVG x = 40 (sat at -90°) to x = 600 (sat at +90°) in a
// 640 x 400 viewBox. Pointer input must use the same transform, inverted.
export const SKY_X0 = 40;
export const SKY_W = 560;
export function skyX(deg) {
  return SKY_X0 + ((deg + 90) / 180) * SKY_W;
}
export function aimFromSkyX(x) {
  return -90 + ((x - SKY_X0) / SKY_W) * 180;
}

/** Invert a 2D affine matrix { a, b, c, d, e, f } (DOMMatrix layout). */
export function invertMatrix(m) {
  const det = m.a * m.d - m.b * m.c;
  if (!det) return null;
  return {
    a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det, f: (m.b * m.e - m.a * m.f) / det,
  };
}

/** Map a point through an affine matrix: client px -> SVG units with the inverse screen CTM. */
export function applyMatrix(m, x, y) {
  return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
}

export const LEVELS = [
  {
    id: 'overhead',
    name: 'Overhead pass',
    summary: 'The CubeSat flies high over the station. Catch 8 packets on a dipole.',
    closeKm: 500,
    farKm: 1400,
    packets: 8,
    antenna: 'dipole',
    antennaLocked: true,
  },
  {
    id: 'low-pass',
    name: 'Low pass',
    summary: 'A low pass stays farther away. You may need more power, a slower rate, or both.',
    closeKm: 900,
    farKm: 2100,
    packets: 8,
    antenna: 'dipole',
    antennaLocked: true,
  },
  {
    id: 'pick-antenna',
    name: 'Pick an antenna',
    summary: 'Choose a ground antenna as well as power and rate. Catch 10 packets.',
    closeKm: 800,
    farKm: 2000,
    packets: 10,
    antenna: 'dipole',
    antennaLocked: false,
  },
  {
    id: 'power-care',
    name: 'Power care',
    summary: 'Catch 10 packets, but try not to leave the transmitter on 1 W the whole pass.',
    closeKm: 600,
    farKm: 1800,
    packets: 10,
    antenna: 'yagi',
    antennaLocked: true,
    carePower: true,
  },
  {
    id: 'distant-contact', name: 'Distant contact',
    summary: 'Catch 16 packets on a distant pass. Choose an antenna and keep average transmitter power at or below 200 mW.',
    closeKm: 1050, farKm: 2300, packets: 16, antenna: 'dipole', antennaLocked: false, carePower: true,
  },
];

/** Free-space path loss in dB. Range is in km, frequency in MHz (ITU-R P.525). */
export function fsplDb(rangeKm, freqMHz = FREQ_MHZ) {
  const r = Math.max(rangeKm, 0.001);
  const f = Math.max(freqMHz, 0.001);
  return 20 * Math.log10(r) + 20 * Math.log10(f) + 32.45;
}

export function rangeKm(level, phase) {
  const t = 2 * phase - 1;
  return level.closeKm + (level.farKm - level.closeKm) * t * t;
}

export function receivedDbm(ptDbm, gtDb, grDb, rangeKm, freqMHz = FREQ_MHZ, extraLossDb = EXTRA_LOSS_DB) {
  return ptDbm + gtDb + grDb - fsplDb(rangeKm, freqMHz) - extraLossDb;
}

/** A simple noise-floor model: kTB plus a few dB of receiver noise, referenced to 1200 bit/s. */
export const NOISE_FLOOR_1200_DBM = -137;
export function noiseFloorDbm(bitrate) {
  return NOISE_FLOOR_1200_DBM + 10 * Math.log10(bitrate / 1200);
}

export function snrDb(prDbm, bitrate) {
  return prDbm - noiseFloorDbm(bitrate);
}

export function createGame(level, seed = 1) {
  return {
    level,
    seed,
    t: 0,
    ended: false,
    won: false,
    message: '',
    phase: 0,
    rangeKm: level.farKm,
    power: 20,
    rate: 9600,
    antenna: level.antenna,
    prDbm: 0,
    snrDb: 0,
    linked: false,
    packets: 0,
    missed: 0,
    airS: 0,
    energy: 0,
    aim: -90,
    satDeg: -90,
    offDeg: 0,
    pointLoss: 0,
    stars: 0,
  };
}

export function setPower(game, dbm) {
  if (game.ended || !POWERS[dbm]) return game;
  game.power = dbm;
  return game;
}

export function setRate(game, rate) {
  if (game.ended || !RATES[rate]) return game;
  if (rate !== game.rate) game.airS = 0;
  game.rate = rate;
  return game;
}

export function setAntenna(game, id) {
  if (game.ended || game.level.antennaLocked || !ANTENNAS[id]) return game;
  game.antenna = id;
  return game;
}

function linkState(game) {
  const ant = ANTENNAS[game.antenna];
  const sat = satAngle(game.phase);
  const off = sat - game.aim;
  const loss = pointingLossDb(off, ant.beamDeg);
  const pr = receivedDbm(game.power, GT_DB, ant.gr, game.rangeKm) - loss;
  const snr = snrDb(pr, game.rate);
  return { pr, snr, linked: snr >= RATES[game.rate].requiredSnr, sat, off, loss };
}

export function step(game, _input, dt) {
  if (game.ended) return game;
  const elapsed = Math.min(dt, PASS_S - game.t);
  game.t += elapsed;
  game.phase = game.t / PASS_S;
  game.rangeKm = rangeKm(game.level, game.phase);
  const link = linkState(game);
  game.prDbm = link.pr;
  game.snrDb = link.snr;
  game.linked = link.linked;
  game.satDeg = link.sat;
  game.offDeg = link.off;
  game.pointLoss = link.loss;
  game.energy += Math.pow(10, game.power / 10) * elapsed; // mW·s
  if (link.linked) {
    const { packetSeconds } = RATES[game.rate];
    game.airS += elapsed;
    while (game.airS >= packetSeconds) {
      game.airS -= packetSeconds;
      game.packets += 1;
    }
  } else if (game.airS > 0) {
    game.missed += 1;
    game.airS = 0;
  }
  if (game.t >= PASS_S) {
    game.ended = true;
    const enough = game.packets >= game.level.packets;
    const avgMw = game.energy / PASS_S;
    const careful = !game.level.carePower || avgMw <= 200; // 200 mW average
    game.won = enough && careful;
    if (game.won) {
      const extra = game.packets - game.level.packets;
      let stars = extra >= 6 ? 3 : extra >= 2 ? 2 : 1;
      if (avgMw <= 50) stars = Math.max(stars, 3);
      else if (avgMw <= 150) stars = Math.max(stars, 2);
      game.stars = stars;
      game.message = `You caught ${game.packets} packets at 437 MHz, on a ${Math.round(avgMw)} mW average.`;
    } else if (!enough) {
      game.message = `You needed ${game.level.packets} packets, and caught ${game.packets}. Try more power, a slower rate, or a better antenna when the satellite is far.`;
    } else {
      game.message = 'You caught enough packets, but the average power stayed too high. Drop to 100 mW or 10 mW when the satellite is close.';
    }
  }
  return game;
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
