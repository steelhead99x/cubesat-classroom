// Game rules for /games/hold-the-point/. A sped-up 1U attitude model with one
// reaction wheel. The numbers are a desk scale so a class can talk about
// pointing error, torque and wheel saturation.

export const GAME_S = 45;
export const LIMIT_DEG = 8;
export const I_BODY = 0.0022;      // kg m^2, teaching 1U
export const H_MAX = 0.0032;       // N·m·s, wheel momentum limit
export const T_WHEEL = 0.00035;    // N·m, command torque

export const LEVELS = [
  {
    id: 'settle',
    name: 'Settle',
    summary: 'The CubeSat starts a little off. Nudge the wheel until the error is small, then coast.',
    duration: 30,
    startDeg: 18,
    startRate: 0,
    distNm: 0,
    distPeriod: 12,
    contactStart: 0,
    contactEnd: 30,
    holdS: 12,
  },
  {
    id: 'nudge',
    name: 'A nudge',
    summary: 'A small disturbance keeps pushing. Pulse the wheel to stay inside the limit.',
    duration: 40,
    startDeg: 6,
    startRate: 0,
    distNm: 0.00008,
    distPeriod: 10,
    contactStart: 0,
    contactEnd: 40,
    holdS: 22,
  },
  {
    id: 'pass',
    name: 'Hold the pass',
    summary: 'Keep the antenna inside 8° during the contact window in the middle of the pass.',
    duration: 45,
    startDeg: -10,
    startRate: 1.5,
    distNm: 0.00006,
    distPeriod: 14,
    contactStart: 16,
    contactEnd: 34,
    holdS: 12,
  },
  {
    id: 'saturated',
    name: 'Don’t fill the wheel',
    summary: 'A stronger disturbance will fill the wheel if you hold the torque on. Pulse, then coast.',
    duration: 45,
    startDeg: 8,
    startRate: 0,
    distNm: 0.00016,
    distPeriod: 9,
    contactStart: 10,
    contactEnd: 40,
    holdS: 16,
  },
  {
    id: 'late-contact', name: 'Late contact',
    summary: 'Brake the initial spin before contact opens at 18 seconds. Hold steady for 14 seconds while the wheel fights a changing push.',
    duration: 44, startDeg: 15, startRate: 1.2, distNm: 0.00012, distPeriod: 11, contactStart: 18, contactEnd: 37, holdS: 14,
  },
];

export function createGame(level, seed = 1) {
  return {
    level,
    seed,
    t: 0,
    ended: false,
    won: false,
    message: '',
    thetaDeg: level.startDeg,
    omegaDegS: level.startRate,
    h: 0,
    command: 0, // -1, 0, +1
    saturated: false,
    holdS: 0,
    inContact: false,
    peakAbs: Math.abs(level.startDeg),
    stars: 0,
  };
}

export function setCommand(game, command) {
  if (game.ended) return game;
  const n = Number(command);
  game.command = Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
  return game;
}

export function disturbance(level, t) {
  if (!level.distNm) return 0;
  return level.distNm * Math.sin((2 * Math.PI * t) / level.distPeriod);
}

export function step(game, _input, dt) {
  if (game.ended) return game;
  const level = game.level;
  game.t = Math.min(level.duration, game.t + dt);
  game.inContact = game.t >= level.contactStart && game.t <= level.contactEnd;

  let torque = game.command * T_WHEEL;
  const nextH = game.h + torque * dt;
  if (Math.abs(nextH) > H_MAX && Math.sign(torque) === Math.sign(game.h || torque)) {
    torque = 0;
    game.saturated = true;
    game.h = Math.sign(game.h || nextH) * H_MAX;
  } else {
    game.h = Math.max(-H_MAX, Math.min(H_MAX, nextH));
    game.saturated = Math.abs(game.h) >= H_MAX * 0.98;
  }

  const tDist = disturbance(level, game.t);
  // Body: I * alpha = -wheel torque + disturbance
  const alpha = ((-torque + tDist) / I_BODY) * (180 / Math.PI); // deg/s^2
  game.omegaDegS += alpha * dt;
  game.thetaDeg += game.omegaDegS * dt;
  game.peakAbs = Math.max(game.peakAbs, Math.abs(game.thetaDeg));

  if (game.inContact && Math.abs(game.thetaDeg) <= LIMIT_DEG) game.holdS += dt;

  if (game.t >= level.duration) {
    game.ended = true;
    game.command = 0;
    const ok = game.holdS + 1e-9 >= level.holdS;
    game.won = ok;
    if (ok) {
      const margin = game.holdS - level.holdS;
      game.stars = margin >= 8 ? 3 : margin >= 3 ? 2 : 1;
      if (game.peakAbs <= LIMIT_DEG + 2) game.stars = Math.max(game.stars, 3);
    }
    game.message = resultMessage(game);
  }
  return game;
}

export function resultMessage(game) {
  const held = game.holdS.toFixed(1);
  if (game.won) return `You held the point for ${held} s inside ${LIMIT_DEG}°.`;
  const goal = game.level.holdS;
  return game.saturated
    ? `The wheel filled up, and you only held ${held} s of the ${goal} s needed.`
    : `You held ${held} s inside ${LIMIT_DEG}°, and needed ${goal} s. Pulse the other way before the error grows.`;
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
