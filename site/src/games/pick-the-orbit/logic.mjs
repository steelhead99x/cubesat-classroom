// Game rules for /games/pick-the-orbit/. A circular low-Earth orbit desk model:
// period, eclipse fraction (sun in the orbit plane) and how many passes
// a day you get, so a class can match an orbit to a mission.

export const MU = 398600.4418; // km^3/s^2
export const RE = 6371;        // km, mean Earth radius
export const ALT_MIN = 300;
export const ALT_MAX = 1200;
export const INC_MIN = 0;
export const INC_MAX = 98;

export function semiMajorKm(altKm) {
  return RE + altKm;
}

export function periodS(altKm) {
  const a = semiMajorKm(altKm);
  return 2 * Math.PI * Math.sqrt((a * a * a) / MU);
}

export function periodMin(altKm) {
  return periodS(altKm) / 60;
}

/** Eclipse fraction for a circular orbit with the sun in the orbit plane (β = 0). */
export function eclipseFraction(altKm) {
  const a = semiMajorKm(altKm);
  const c = RE / a;
  if (c >= 1) return 1;
  return Math.acos(Math.sqrt(1 - c * c)) / Math.PI;
}

export function eclipseMin(altKm) {
  return eclipseFraction(altKm) * periodMin(altKm);
}

export function passesPerDay(altKm) {
  return 86400 / periodS(altKm);
}

/** Highest Earth latitude a circular orbit at this inclination can fly over. */
export function maxLatitude(incDeg) {
  const inc = Math.abs(incDeg);
  return inc > 90 ? 180 - inc : inc;
}

export const LEVELS = [
  {
    id: 'frequent-contact',
    name: 'Fast orbit',
    summary: 'The mission calls for a fast orbit. Reach at least 15 orbits per day.',
    minPasses: 15,
  },
  {
    id: 'see-the-poles',
    name: 'See the poles',
    summary: 'A camera mission needs to fly over the poles. Set inclination to at least 80°, and keep eclipse under 37% of the orbit.',
    minInc: 80,
    maxEclipse: 0.37,
  },
  {
    id: 'meet-the-station',
    name: 'Meet the station',
    summary: 'Match a station like the ISS: period within 2 minutes of 93 minutes, and inclination within 3° of 51.6°.',
    periodMin: 93,
    periodTol: 2,
    inc: 51.6,
    incTol: 3,
  },
  {
    id: 'power-and-coverage',
    name: 'Power and coverage',
    summary: 'A mid-latitude station at 45° must be flown over, with at least 14 orbits a day and an eclipse no longer than 36% of the orbit.',
    minInc: 45,
    minPasses: 14,
    maxEclipse: 0.36,
  },
  {
    id: 'polar-survey', name: 'Polar survey',
    summary: 'Reach 80° latitude, circle Earth in 98 ± 1 minutes, and spend at most 37% of each orbit in shadow.',
    minInc: 80, periodMin: 98, periodTol: 1, maxEclipse: 0.37,
  },
];

export function createGame(level, seed = 1) {
  return {
    level,
    seed,
    altKm: 500,
    incDeg: 50,
    ended: false,
    won: false,
    message: '',
    stars: 0,
  };
}

export function setAlt(game, altKm) {
  if (game.ended) return game;
  game.altKm = Math.max(ALT_MIN, Math.min(ALT_MAX, altKm));
  return game;
}

export function setInc(game, incDeg) {
  if (game.ended) return game;
  game.incDeg = Math.max(INC_MIN, Math.min(INC_MAX, incDeg));
  return game;
}

export function fits(level, altKm, incDeg) {
  const reasons = [];
  if (level.minPasses != null && passesPerDay(altKm) < level.minPasses) {
    reasons.push(`Need at least ${level.minPasses} orbits a day.`);
  }
  if (level.minInc != null && maxLatitude(incDeg) + 1e-9 < level.minInc) {
    reasons.push(`Inclination must be at least ${level.minInc}°.`);
  }
  if (level.maxEclipse != null && eclipseFraction(altKm) > level.maxEclipse + 1e-9) {
    reasons.push(`Eclipse must stay at or under ${(level.maxEclipse * 100).toFixed(0)}% of the orbit.`);
  }
  if (level.periodMin != null && Math.abs(periodMin(altKm) - level.periodMin) > level.periodTol) {
    reasons.push(`Period must be within ${level.periodTol} minutes of ${level.periodMin} minutes.`);
  }
  if (level.inc != null && Math.abs(incDeg - level.inc) > level.incTol) {
    reasons.push(`Inclination must be within ${level.incTol}° of ${level.inc}°.`);
  }
  return { ok: reasons.length === 0, reasons };
}

export function confirm(game) {
  if (game.ended) return game;
  const result = fits(game.level, game.altKm, game.incDeg);
  game.ended = true;
  game.won = result.ok;
  if (result.ok) {
    // Margins for stars: closer to the easy side of each limit earns more.
    let stars = 1;
    const level = game.level;
    if (level.minPasses != null && passesPerDay(game.altKm) >= level.minPasses + 0.8) stars = Math.max(stars, 2);
    if (level.maxEclipse != null && eclipseFraction(game.altKm) <= level.maxEclipse - 0.015) stars = Math.max(stars, 2);
    if (level.periodMin != null && Math.abs(periodMin(game.altKm) - level.periodMin) <= 0.6) stars = Math.max(stars, 3);
    if (level.inc != null && Math.abs(game.incDeg - level.inc) <= 1) stars = Math.max(stars, 3);
    if (level.minInc != null && game.incDeg >= Math.min(98, level.minInc + 8)) stars = Math.max(stars, 3);
    if (stars === 1 && result.ok) stars = 2;
    if (level.periodMin != null || level.maxEclipse != null) {
      /* keep computed stars */
    }
    game.stars = stars;
    game.message = `This orbit fits the mission: ${periodMin(game.altKm).toFixed(1)} minute period, ${passesPerDay(game.altKm).toFixed(1)} orbits a day, eclipse ${(eclipseFraction(game.altKm) * 100).toFixed(1)}%.`;
  } else {
    game.stars = 0;
    game.message = result.reasons.join(' ');
  }
  return game;
}

export function reset(game) {
  const next = createGame(game.level, game.seed);
  next.altKm = game.altKm;
  next.incDeg = game.incDeg;
  return next;
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
