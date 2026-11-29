// Game rules for /games/pick-the-orbit/. You plan a circular low-Earth orbit
// on a globe, then launch. Period, eclipse and how many times you fly a
// target come from the altitude and inclination you placed.
//
// Constants and figures (sources in quest/m0/pick-the-orbit.md):
//   μ = 398600.4418 km^3/s^2 (Earth GM, IERS / NASA)
//   R  = 6371 km mean radius (IUGG)
//   ISS: ~51.64° inclination, ~400–420 km, period ~92.6 min (NASA ISS facts)
//   Landsat 8: 705 km, 98.2° sun-synchronous (NASA Landsat)
// Eclipse fraction assumes the sun lies in the orbit plane (β = 0), the
// longest eclipse a circular orbit sees — a conservative power case.

export const MU = 398600.4418; // km^3/s^2
export const RE = 6371;        // km, mean Earth radius
export const ALT_MIN = 300;
export const ALT_MAX = 1200;
export const INC_MIN = 0;
export const INC_MAX = 98;
export const SIDEREAL_DAY_S = 86164;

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

/**
 * Sample the ground track for one Earth day. Latitude comes from inclination
 * and argument of latitude; longitude walks west as Earth turns.
 */
export function groundTrack(altKm, incDeg, samples = 360, raanDeg = 0) {
  const points = [];
  const dt = SIDEREAL_DAY_S / samples;
  for (let i = 0; i <= samples; i++) points.push(trackPoint(altKm, incDeg, raanDeg, i * dt));
  return points;
}

/** Ground-track point at time t (s) for a circular orbit. */
export function trackPoint(altKm, incDeg, raanDeg, t) {
  const inc = incDeg * Math.PI / 180;
  const period = periodS(altKm);
  const omegaE = (2 * Math.PI) / SIDEREAL_DAY_S;
  const u = (2 * Math.PI * t) / period;
  const lat = Math.asin(Math.sin(inc) * Math.sin(u)) * 180 / Math.PI;
  const lonRaw = Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) - omegaE * t + raanDeg * Math.PI / 180;
  let lon = lonRaw * 180 / Math.PI;
  lon = ((lon + 180) % 360 + 360) % 360 - 180;
  return { t, lat, lon };
}

/** Equirectangular distance in degrees from a track point to a target. */
export function distanceDeg(p, target) {
  const dLat = p.lat - target.lat;
  const dLon = Math.min(Math.abs(p.lon - target.lon), 360 - Math.abs(p.lon - target.lon));
  return Math.hypot(dLat, dLon * Math.cos(target.lat * Math.PI / 180));
}

/**
 * Passes over a target in one sidereal day, without missing short ones.
 *
 * A pass can slip between two coarse samples (180 s apart at 480 samples, so
 * about 11° of track). Each coarse local minimum of the distance is refined
 * with a golden-section search, and each pass edge is found by bisection on
 * the station-radius crossing, so the count matches a very fine sampling.
 * Returns { windows: [{ start, end, closestT, closestDeg }], closestDeg }.
 */
export function passWindows(altKm, incDeg, raanDeg, target, radiusDeg, samples = 480) {
  const T = SIDEREAL_DAY_S;
  const dt = T / samples;
  const at = (t) => distanceDeg(trackPoint(altKm, incDeg, raanDeg, t), target);
  const pts = [];
  for (let i = 0; i <= samples; i++) { const t = i * dt; pts.push({ t, d: at(t) }); }
  // Refine every coarse local minimum (ends included) with golden-section search.
  const extra = [];
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i <= samples; i++) {
    const prev = i > 0 ? pts[i - 1].d : Infinity;
    const next = i < samples ? pts[i + 1].d : Infinity;
    if (pts[i].d > prev || pts[i].d > next) continue;
    let a = Math.max(0, pts[i].t - dt), b = Math.min(T, pts[i].t + dt);
    let c = b - g * (b - a), e = a + g * (b - a), fc = at(c), fe = at(e);
    while (b - a > 0.5) {
      if (fc < fe) { b = e; e = c; fe = fc; c = b - g * (b - a); fc = at(c); }
      else { a = c; c = e; fc = fe; e = a + g * (b - a); fe = at(e); }
    }
    const t = (a + b) / 2;
    extra.push({ t, d: at(t) });
  }
  const all = pts.concat(extra).sort((p, q) => p.t - q.t);
  const edge = (lo, hi) => {
    // Bisection on the station-radius crossing between an outside and an inside sample.
    const loIn = at(lo) <= radiusDeg;
    for (let k = 0; k < 40 && hi - lo > 0.5; k++) {
      const m = (lo + hi) / 2;
      if ((at(m) <= radiusDeg) === loIn) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
  const windows = [];
  let cur = null;
  let closestDeg = Infinity;
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p.d < closestDeg) closestDeg = p.d;
    if (p.d <= radiusDeg) {
      if (!cur) cur = { start: i === 0 ? p.t : edge(all[i - 1].t, p.t), end: p.t, closestT: p.t, closestDeg: p.d };
      cur.end = p.t;
      if (p.d < cur.closestDeg) { cur.closestDeg = p.d; cur.closestT = p.t; }
    } else if (cur) {
      cur.end = edge(all[i - 1].t, p.t);
      windows.push(cur); cur = null;
    }
  }
  if (cur) windows.push(cur);
  return { windows, closestDeg };
}

/** Closest approach, in degrees, of the ground track to a lat/lon target. */
export function closestApproachDeg(points, target) {
  let best = 180;
  for (const p of points) {
    const dLat = p.lat - target.lat;
    const dLon = Math.min(Math.abs(p.lon - target.lon), 360 - Math.abs(p.lon - target.lon));
    // Simple equirectangular degrees; good enough for a 5–8° hit radius.
    const d = Math.hypot(dLat, dLon * Math.cos(target.lat * Math.PI / 180));
    if (d < best) best = d;
  }
  return best;
}

/** Count distinct passes (clusters of samples inside the hit radius). */
export function passCount(points, target, radiusDeg) {
  let count = 0;
  let inside = false;
  for (const p of points) {
    const dLat = p.lat - target.lat;
    const dLon = Math.min(Math.abs(p.lon - target.lon), 360 - Math.abs(p.lon - target.lon));
    const d = Math.hypot(dLat, dLon * Math.cos(target.lat * Math.PI / 180));
    if (d <= radiusDeg) {
      if (!inside) { count += 1; inside = true; }
    } else inside = false;
  }
  return count;
}

export const LEVELS = [
  {
    id: 'over-svalbard',
    name: 'Over Svalbard',
    summary: 'A climate CubeSat needs to fly the Svalbard downlink at Ny-Ålesund, 78.9° N. Tilt the orbit until the track crosses the station.',
    targets: [{ id: 'nyaalesund', name: 'Ny-Ålesund', lat: 78.9, lon: 11.9, radius: 6, need: 1 }],
    windowMs: 0,
  },
  {
    id: 'frequent-contact',
    name: 'Frequent contact',
    summary: 'A mid-latitude classroom station at 45° N, 10° E needs at least two passes in a day, and the orbit must close at least 15 times a day.',
    targets: [{ id: 'classroom', name: 'Classroom station', lat: 45, lon: 10, radius: 7, need: 2 }],
    minPasses: 15,
    windowMs: 0,
  },
  {
    id: 'meet-the-station',
    name: 'Meet the station',
    summary: 'Match the ISS: period within 2 minutes of 92.6 minutes, inclination within 2° of 51.64°, and fly over the station’s 51.6° ground-track belt.',
    targets: [{ id: 'iss-belt', name: 'ISS latitude belt', lat: 51.64, lon: -80, radius: 8, need: 1 }],
    periodMin: 92.6,
    periodTol: 2,
    inc: 51.64,
    incTol: 2,
    windowMs: 45000,
  },
  {
    id: 'power-and-coverage',
    name: 'Power and coverage',
    summary: 'Cover a 45° N station at least twice a day, keep eclipse at or under 36% of the orbit, and stay at or above 400 km so drag is not weeks-to-decay.',
    targets: [{ id: 'classroom', name: 'Classroom station', lat: 45, lon: -75, radius: 7, need: 2 }],
    maxEclipse: 0.36,
    minAlt: 400,
    windowMs: 40000,
  },
  {
    id: 'sun-sync-survey',
    name: 'Sun-sync survey',
    summary: 'A Landsat-class polar survey: fly over 78° N, period within 2 minutes of 98.8 minutes (about 705 km), inclination within 2° of 98.2°, eclipse no more than 36%.',
    targets: [{ id: 'polar', name: 'High Arctic', lat: 78.5, lon: 16, radius: 7, need: 1 }],
    periodMin: 98.8,
    periodTol: 2,
    inc: 98.2,
    incTol: 2,
    maxEclipse: 0.36,
    windowMs: 35000,
  },
];

export function createGame(level, seed = 1) {
  // Default starting orbit sits in a useful mid-LEO, not already on the answer.
  const startAlt = level.id === 'meet-the-station' ? 600 : 500;
  const startInc = level.id === 'over-svalbard' ? 50 : 55;
  return {
    level,
    seed,
    altKm: startAlt,
    incDeg: startInc,
    raanDeg: (seed * 37) % 360,
    t: 0,
    launched: false,
    ended: false,
    won: false,
    message: '',
    stars: 0,
    score: 0,
    sim: null, // filled at launch
  };
}

export function setAlt(game, altKm) {
  if (game.ended || game.launched) return game;
  game.altKm = Math.max(ALT_MIN, Math.min(ALT_MAX, altKm));
  return game;
}

export function setInc(game, incDeg) {
  if (game.ended || game.launched) return game;
  game.incDeg = Math.max(INC_MIN, Math.min(INC_MAX, incDeg));
  return game;
}

export function setRaan(game, raanDeg) {
  if (game.ended || game.launched) return game;
  let v = raanDeg % 360;
  if (v < 0) v += 360;
  game.raanDeg = v;
  return game;
}

export function evaluate(level, altKm, incDeg, raanDeg = 0) {
  const reasons = [];
  const track = groundTrack(altKm, incDeg, 480, raanDeg);
  const hits = [];
  for (const target of level.targets ?? []) {
    const { windows, closestDeg: closest } = passWindows(altKm, incDeg, raanDeg, target, target.radius);
    const n = windows.length;
    hits.push({ id: target.id, name: target.name, passes: n, closest, need: target.need, ok: n >= target.need });
    if (n < target.need) {
      reasons.push(`${target.name} needs ${target.need} pass${target.need === 1 ? '' : 'es'}; this orbit gives ${n}.`);
    }
  }
  if (level.minPasses != null && passesPerDay(altKm) < level.minPasses) {
    reasons.push(`Need at least ${level.minPasses} orbits a day; this altitude gives ${passesPerDay(altKm).toFixed(1)}.`);
  }
  if (level.minInc != null && maxLatitude(incDeg) + 1e-9 < level.minInc) {
    reasons.push(`Inclination must reach at least ${level.minInc}° latitude.`);
  }
  if (level.maxEclipse != null && eclipseFraction(altKm) > level.maxEclipse + 1e-9) {
    reasons.push(`Eclipse is ${(eclipseFraction(altKm) * 100).toFixed(1)}% of the orbit; it must stay at or under ${(level.maxEclipse * 100).toFixed(0)}%.`);
  }
  if (level.periodMin != null && Math.abs(periodMin(altKm) - level.periodMin) > level.periodTol) {
    reasons.push(`Period is ${periodMin(altKm).toFixed(1)} min; it must be within ${level.periodTol} min of ${level.periodMin} min.`);
  }
  if (level.inc != null && Math.abs(incDeg - level.inc) > level.incTol) {
    reasons.push(`Inclination is ${incDeg.toFixed(1)}°; it must be within ${level.incTol}° of ${level.inc}°.`);
  }
  if (level.minAlt != null && altKm < level.minAlt) {
    reasons.push(`Altitude ${altKm} km is below the ${level.minAlt} km drag floor for this mission.`);
  }
  return {
    ok: reasons.length === 0,
    reasons,
    hits,
    periodMin: periodMin(altKm),
    passes: passesPerDay(altKm),
    eclipse: eclipseFraction(altKm),
    maxLat: maxLatitude(incDeg),
    track,
  };
}

export function tick(game, dtMs) {
  if (game.ended) return game;
  game.t += Math.max(0, dtMs);
  if (!game.launched && game.level.windowMs > 0 && game.t >= game.level.windowMs) {
    // Window closed — launch whatever is set, even if it will fail.
    return launch(game);
  }
  return game;
}

export function windowLeft(game) {
  if (!game.level.windowMs || game.launched) return null;
  return Math.max(0, game.level.windowMs - game.t);
}

export function launch(game) {
  if (game.ended || game.launched) return game;
  game.launched = true;
  const result = evaluate(game.level, game.altKm, game.incDeg, game.raanDeg);
  game.sim = result;
  game.ended = true;
  game.won = result.ok;
  if (result.ok) {
    let stars = 1;
    const level = game.level;
    if (level.periodMin != null && Math.abs(periodMin(game.altKm) - level.periodMin) <= 0.6) stars = Math.max(stars, 3);
    if (level.inc != null && Math.abs(game.incDeg - level.inc) <= 0.8) stars = Math.max(stars, 3);
    if (level.maxEclipse != null && eclipseFraction(game.altKm) <= level.maxEclipse - 0.015) stars = Math.max(stars, 2);
    if (level.minPasses != null && passesPerDay(game.altKm) >= level.minPasses + 0.8) stars = Math.max(stars, 2);
    const closeHits = (result.hits ?? []).every(h => h.closest <= (level.targets.find(t => t.id === h.id)?.radius ?? 8) * 0.5);
    if (closeHits) stars = Math.max(stars, 2);
    if (stars === 1) stars = 2;
    game.stars = stars;
    game.score = 200 + stars * 100 + Math.round((result.hits ?? []).reduce((s, h) => s + h.passes, 0) * 15);
    game.message = `Orbit holds: ${periodMin(game.altKm).toFixed(1)} min period, ${passesPerDay(game.altKm).toFixed(1)} orbits a day, eclipse ${(eclipseFraction(game.altKm) * 100).toFixed(1)}%.`;
  } else {
    game.stars = 0;
    game.score = 0;
    game.message = result.reasons.join(' ');
  }
  return game;
}

/** @deprecated Use launch(); kept so older call sites still compile during the swap. */
export const confirm = launch;

export function reset(game) {
  return createGame(game.level, game.seed);
}

export function fits(level, altKm, incDeg, raanDeg = 0) {
  const r = evaluate(level, altKm, incDeg, raanDeg);
  return { ok: r.ok, reasons: r.reasons };
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
