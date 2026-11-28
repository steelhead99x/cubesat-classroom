// Game rules for /games/recovery-clock/. A model rocket flies up, its motor kicks the chute out
// near the top, and the player decides when the chute opens (the way a Jolly Logic Chute
// Release does in real hobby rockets). Open high and the wind carries it into the trees. Open
// low and it may not slow down in time. Everything is in metres, seconds and kilograms.
//
// Motor data: NAR certification figures as listed on thrustcurve.org (checked 28 Nov 2026).
//   B6: 4.3 N·s, 0.9 s burn, 12.1 N peak, 19 g loaded, 6 g propellant, delays 0/2/4/6 s
//   C6: 8.8 N·s, 1.9 s burn, 14.1 N peak, 24 g loaded, 11 g propellant, delays 0/3/5/7 s
//   D12: 16.8 N·s, 1.7 s burn, 29.7 N peak, 44 g loaded, 21 g propellant, delays 0/3/5/7 s

export const G = 9.81;
export const RHO = 1.225;            // kg/m³, sea-level air
export const SAFE_MS = 4.6;          // about 15 ft/s, a common hobby landing target
export const BREAK_MS = 6.0;         // faster than this and a fin or the body tube cracks
export const BODY_CDA = 0.75 * Math.PI * 0.0124 ** 2; // BT-50 body tube, 24.8 mm, Cd 0.75
export const WRAPPED_CDA = 0.004;    // chute still bundled: the rocket tumbles down fast
export const CHUTE_CD = 0.75;        // flat plastic parachute
export const INFLATE_S = 0.5;
export const WARP = 4;               // time runs 4× while the chute is open and high
export const ROD_M = 0.91;           // a 36 inch (0.91 m) launch rod
export const TILTS = [0, 5, 10, 15, 20]; // degrees into the wind; the NAR safety code allows up to 30°

export const MOTORS = {
  B6: { name: 'B6-4', impulse: 4.3, burn: 0.9, peak: 12.1, loaded: 0.019, prop: 0.006, delay: 4 },
  C6: { name: 'C6-5', impulse: 8.8, burn: 1.9, peak: 14.1, loaded: 0.024, prop: 0.011, delay: 5 },
  D12: { name: 'D12-5', impulse: 16.8, burn: 1.7, peak: 29.7, loaded: 0.044, prop: 0.021, delay: 5 },
};

export const CHUTES = [
  { id: 30, name: '30 cm', diameter: 0.30 },
  { id: 45, name: '45 cm', diameter: 0.45 },
  { id: 60, name: '60 cm', diameter: 0.60 },
];

export const LEVELS = [
  {
    id: 'first-flight', name: 'First flight',
    summary: 'A calm day and a small motor. Tap to open the chute on the way down, and land it in the flags.',
    motor: 'B6', empty: 0.045, chutes: [45], chute: 45, tilts: [0], tilt: 0, wind: 1.5, gust: 0,
    zoneX: 15, zoneR: 40, hazardX: 230, hazard: 'trees', pondX: -100, hint: true,
  },
  {
    id: 'breezy', name: 'Breezy field',
    summary: 'A C6 flies twice as high and the wind is up. Tilt the launch rod into the wind, pick a chute, and open it late enough that it does not drift away.',
    motor: 'C6', empty: 0.045, chutes: [30, 45, 60], chute: 45, tilts: [0, 5, 10, 15, 20], tilt: 0, wind: 3.5, gust: 0,
    zoneX: 35, zoneR: 35, hazardX: 200, hazard: 'trees', pondX: -90, hint: true,
  },
  {
    id: 'small-field', name: 'Small field',
    summary: 'There is a road 130 m downwind. Open low, but leave the chute enough height to slow down.',
    motor: 'C6', empty: 0.045, chutes: [30, 45, 60], chute: 30, tilts: [0, 5, 10, 15, 20], tilt: 0, wind: 5, gust: 0,
    zoneX: 30, zoneR: 25, hazardX: 130, hazard: 'road', pondX: -80, hint: false,
  },
  {
    id: 'egg-lofter', name: 'Egg lofter',
    summary: 'A 120 g rocket carrying a raw egg on a D12. Heavy things fall fast. A small chute will crack it.',
    motor: 'D12', empty: 0.12, chutes: [30, 45, 60], chute: 30, tilts: [0, 5, 10, 15, 20], tilt: 0, wind: 3, gust: 0,
    zoneX: 45, zoneR: 30, hazardX: 220, hazard: 'trees', pondX: -90, hint: false,
  },
  {
    id: 'gusty', name: 'Gusty day',
    summary: 'The wind swings between about 1 and 7 m/s. Watch the windsock and open on a lull.',
    motor: 'C6', empty: 0.045, chutes: [30, 45, 60], chute: 45, tilts: [0, 5, 10, 15, 20], tilt: 0, wind: 4, gust: 3,
    zoneX: 40, zoneR: 25, hazardX: 180, hazard: 'trees', pondX: -90, hint: false,
  },
];

export function chuteCdA(diameterM) {
  return CHUTE_CD * Math.PI * (diameterM / 2) ** 2;
}

/** Thrust in newtons: a quick spike to the peak, then a sustain level that matches the total impulse. */
export function thrustAt(motor, t) {
  if (t < 0 || t >= motor.burn) return 0;
  const tp = 0.2, tf = 0.45;
  const sustain = (motor.impulse - 0.5 * tp * motor.peak - (tf - tp) * motor.peak / 2) / ((tf - tp) / 2 + (motor.burn - tf));
  if (t < tp) return motor.peak * (t / tp);
  if (t < tf) return motor.peak + (sustain - motor.peak) * ((t - tp) / (tf - tp));
  return sustain;
}

/** Mass in kg: the empty rocket plus the motor, losing propellant over the burn. */
export function massAt(level, t) {
  const m = MOTORS[level.motor];
  const burnt = Math.max(0, Math.min(1, t / m.burn));
  return level.empty + m.loaded - m.prop * burnt;
}

/** Steady descent speed in m/s for a mass and drag area: v = √(2mg / ρ·CdA). */
export function terminal(massKg, cda) {
  return Math.sqrt((2 * massKg * G) / (RHO * cda));
}

/** Wind in m/s at a height, with a 1/7 power law from the 10 m value, plus slow gusts. */
export function windAt(level, h, t, seed = 1) {
  const base = level.wind + (level.gust ? level.gust * (0.6 * Math.sin(t * 0.37 + seed) + 0.4 * Math.sin(t * 1.13 + seed * 2.1)) : 0);
  return Math.max(0, base) * Math.pow(Math.max(2, h) / 10, 1 / 7);
}

export function createGame(level, seed = 1) {
  const motor = MOTORS[level.motor];
  return {
    level, seed, motor,
    chute: level.chute,
    tilt: level.tilt ?? 0, pitch: 0, rod: 0,
    phase: 'pad',        // pad → boost → coast → falling (chute ejected, wrapped) → canopy → landed
    t: 0, flightT: 0, x: 0, h: 0, vx: 0, vy: 0,
    apogee: 0, ejectT: 0, openT: -1, openH: -1, inflate: 0,
    landedT: 0, landV: 0, distance: 0, outcome: '',
    ended: false, won: false, message: '', score: 0, stars: 0,
    events: [],
  };
}

export function setChute(game, id) {
  if (game.phase !== 'pad' && game.phase !== 'boost') return game;
  if (game.level.chutes.includes(id)) game.chute = id;
  return game;
}

export function setTilt(game, deg) {
  if (game.phase !== 'pad') return game;
  if ((game.level.tilts ?? TILTS).includes(deg)) game.tilt = deg;
  return game;
}

export function launch(game) {
  if (game.phase === 'pad') { game.phase = 'boost'; game.pitch = -game.tilt * Math.PI / 180; game.events.push('launch'); }
  return game;
}

/** The player asks the chute to open. Only works once the motor has pushed it out. */
export function openChute(game) {
  if (game.phase !== 'falling') return false;
  game.phase = 'canopy';
  game.openT = game.flightT;
  game.openH = game.h;
  game.inflate = 0;
  game.events.push('open');
  return true;
}

export function currentCdA(game) {
  if (game.phase === 'boost' || game.phase === 'coast' || game.phase === 'pad') return BODY_CDA;
  if (game.phase === 'falling') return WRAPPED_CDA;
  const chute = CHUTES.find(c => c.id === game.chute) ?? CHUTES[1];
  return WRAPPED_CDA + (chuteCdA(chute.diameter) - WRAPPED_CDA) * Math.min(1, game.inflate);
}

/** Time multiplier: 4× while the chute is open and well above the ground, so long descents do not drag. */
export function warpFor(game) {
  return game.phase === 'canopy' && game.inflate >= 1 && game.h > 25 ? WARP : 1;
}

/** Height in metres the open chute needs to slow from the wrapped fall speed to within 10% of its steady speed. */
export function slowingHeight(level, chuteId) {
  const m = level.empty + MOTORS[level.motor].loaded - MOTORS[level.motor].prop;
  const chute = CHUTES.find(c => c.id === chuteId) ?? CHUTES[1];
  const g = { level, phase: 'canopy', chute: chute.id, inflate: 0 };
  let v = terminal(m, WRAPPED_CDA), fell = 0;
  const vt = terminal(m, chuteCdA(chute.diameter));
  for (let i = 0; i < 2000 && v > vt * 1.1; i++) {
    const dt = 0.01;
    g.inflate = Math.min(1, g.inflate + dt / INFLATE_S);
    const cda = currentCdA(g);
    v += (G - (0.5 * RHO * cda * v * v) / m) * dt;
    fell += v * dt;
  }
  return Math.round(fell);
}

export function step(game, dtReal) {
  if (game.ended || game.phase === 'pad') return game;
  const warp = warpFor(game);
  let remaining = dtReal * warp;
  while (remaining > 1e-9 && !game.ended) {
    const dt = Math.min(0.01, remaining);
    remaining -= dt;
    physics(game, dt);
  }
  return game;
}

function physics(game, dt) {
  const level = game.level, motor = game.motor;
  game.t += dt;
  game.flightT += dt;
  const m = massAt(level, game.flightT);
  const wind = windAt(level, game.h, game.flightT, game.seed);
  if (game.phase === 'canopy') game.inflate = Math.min(1, game.inflate + dt / INFLATE_S);
  const cda = currentCdA(game);
  const thrust = thrustAt(motor, game.flightT);
  const powered = game.phase === 'boost' || game.phase === 'coast';
  if (powered && game.rod < ROD_M) {
    // On the rod: the rocket can only slide along it, tilted into the wind.
    const v = Math.hypot(game.vx, game.vy);
    const a = (thrust - 0.5 * RHO * cda * v * v) / m - G * Math.cos(game.pitch);
    const nv = Math.max(0, v + a * dt);
    game.vx = nv * Math.sin(game.pitch);
    game.vy = nv * Math.cos(game.pitch);
    game.rod += nv * dt;
  } else {
    // Off the rod: drag acts on the speed through the air. A finned rocket turns its nose into
    // that airflow, so a side wind swings it upwind (weathercocking). Under the chute it just
    // drifts with the air.
    const rx = game.vx - wind, ry = game.vy;
    const air = Math.hypot(rx, ry);
    let ax = 0, ay = -G;
    if (powered && air > 0.5) {
      const target = Math.atan2(rx, ry);
      game.pitch += (target - game.pitch) * Math.min(1, 4 * dt);
      ax += (thrust / m) * Math.sin(game.pitch);
      ay += (thrust / m) * Math.cos(game.pitch);
    }
    const k = (0.5 * RHO * cda * air) / m;
    ax -= k * rx;
    ay -= k * ry;
    game.vx += ax * dt;
    game.vy += ay * dt;
  }
  game.x += game.vx * dt;
  game.h += game.vy * dt;
  game.apogee = Math.max(game.apogee, game.h);

  if (game.phase === 'boost' && game.flightT >= motor.burn) { game.phase = 'coast'; game.events.push('burnout'); }
  if (game.phase === 'coast' && game.flightT >= motor.burn + motor.delay) {
    game.phase = 'falling'; game.ejectT = game.flightT; game.events.push('eject');
  }
  if (game.h <= 0 && game.flightT > 0.5) land(game);
}

function land(game) {
  const level = game.level;
  game.h = 0;
  game.landV = Math.abs(game.vy);
  game.landedT = game.flightT;
  game.ended = true;
  game.distance = Math.abs(game.x - level.zoneX);
  game.events.push('land');
  const fall = game.landV.toFixed(1);
  const opened = game.openT >= 0;
  const hard = game.landV > SAFE_MS;
  if (game.x <= level.pondX) {
    game.outcome = 'pond';
    game.message = `It came down ${Math.round(-game.x)} m upwind, in the pond. Tilt the rod less, or open the chute higher.`;
  } else if (game.x >= level.hazardX) {
    game.outcome = level.hazard;
    game.message = level.hazard === 'road'
      ? `It drifted ${Math.round(game.x)} m onto the road. Open lower or use a smaller chute.`
      : `It drifted ${Math.round(game.x)} m into the trees and is stuck. Open lower or use a smaller chute.`;
  } else if (game.phase === 'coast' || game.phase === 'boost') {
    game.outcome = 'nochute';
    game.message = 'The motor never pushed the chute out.';
  } else if (game.landV > BREAK_MS) {
    if (!opened) {
      game.outcome = 'nochute';
      game.message = `It hit the ground at ${fall} m/s with the chute still wrapped. Tap to open it on the way down.`;
    } else if (game.openH < slowingHeight(level, game.chute)) {
      game.outcome = 'low';
      game.message = `You opened at ${Math.round(game.openH)} m. This chute needs about ${slowingHeight(level, game.chute)} m to slow the rocket, so it landed at ${fall} m/s.`;
    } else {
      game.outcome = 'heavy';
      game.message = `It came down at ${fall} m/s under the ${game.chute} cm chute and cracked. This rocket needs a bigger chute.`;
    }
  } else {
    game.won = true;
    game.outcome = hard ? 'hard' : 'safe';
    const acc = Math.max(0, 1 - game.distance / (2 * level.zoneR));
    game.score = Math.round(300 + 500 * acc + (game.landV <= 3.5 ? 100 : 0) - (hard ? 150 : 0));
    game.stars = game.distance <= level.zoneR / 3 ? 3 : game.distance <= level.zoneR ? 2 : 1;
    if (hard) game.stars = Math.min(game.stars, 2);
    const canopy = opened ? ` ${(game.landedT - game.openT).toFixed(1)} s under the chute.` : '';
    game.message = `Recovered ${Math.round(game.distance)} m from the flags at ${fall} m/s${hard ? ', a hard landing' : ''}.${canopy}`;
  }
  return game;
}

/** Where the rocket would land if the chute opened right now: a rough drift estimate for the hint marker. */
export function predictLanding(game) {
  if (game.phase !== 'falling' && game.phase !== 'canopy') return null;
  const m = massAt(game.level, game.flightT);
  const chute = CHUTES.find(c => c.id === game.chute) ?? CHUTES[1];
  const vt = terminal(m, chuteCdA(chute.diameter));
  const wind = windAt(game.level, game.h / 2, game.flightT, game.seed);
  return game.x + wind * (game.h / vt);
}

/** Simulates a whole flight with the chute opening at a given height (or never). Used by tests and hints. */
export function simulate(level, { chute = level.chute, tilt = level.tilt ?? 0, openAt = null, seed = 1 } = {}) {
  const game = createGame(level, seed);
  setChute(game, chute);
  setTilt(game, tilt);
  launch(game);
  for (let i = 0; i < 20000 && !game.ended; i++) {
    if (openAt !== null && game.phase === 'falling' && game.h <= openAt) openChute(game);
    step(game, 1 / 60);
  }
  return game;
}
