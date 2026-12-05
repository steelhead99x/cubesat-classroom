// Game rules for /games/keep-the-lights-on/. A sped-up 1U CubeSat power budget:
// one ~90-minute low-Earth orbit plays in 45 seconds. Watts and watt-hours are
// taken from flown 1U hardware (sources are in quest/m0/keep-the-lights-on.md).

/** EnduroSat 1U Solar Panel: up to 2.4 W in LEO from one sun-pointing face. */
export const SOLAR_W = 2.4;
/** Clyde Space CS-1UEPS2-20 (and STARBUCK-NANO-PICO) integrated 1U pack: 20 Wh. */
export const BATTERY_WH = 20;
/** The run starts mid-ops, at 40% of nameplate, so the 20 Wh pack still feels tight. */
export const START_FRACTION = 0.4;
/** A 20% state-of-charge floor, in line with typical 1U EPS undervoltage / safe-mode practice. */
export const SAFE_FRACTION = 0.2;
/** About 92.5 min at 400 km; the game uses a round 90 min so a class can do the arithmetic. */
export const REAL_ORBIT_MIN = 90;
export const GAME_ORBIT_S = 45;
/** Bus computer and board keep-alive, about half a watt on a small 1U. */
export const COMPUTER_W = 0.55;
/** Recover is allowed once the pack is 5 percentage points above the floor. */
export const RECOVER_MARGIN = 0.05;

export const LOADS = {
  beacon: { label: 'Beacon', watts: 0.25, hint: 'A 0.25 W UHF beacon chirp so the ground can hear you.' },
  radio: { label: 'Radio', watts: 3.0, hint: 'A 1 W-class UHF downlink. The bus draws about 3 W while it transmits.' },
  camera: { label: 'Camera', watts: 1.6, hint: 'A small 1U camera board, about 1.6 W, only counts a photo in sunlight.' },
};

export const LEVELS = [
  {
    id: 'quiet-orbit',
    name: 'Quiet orbit',
    summary: 'Ride two orbits with the beacon on. Leave the radio and camera off.',
    orbits: 2,
    eclipse: 0.35,
    contacts: 0,
    photos: 0,
    beaconRequired: true,
    contactS: 5,
    contactWindows: [],
  },
  {
    id: 'one-contact',
    name: 'One contact',
    summary: 'Turn the radio on as the ground station comes into view, then switch it off.',
    orbits: 2,
    eclipse: 0.35,
    contacts: 1,
    photos: 0,
    beaconRequired: true,
    contactS: 5,
    contactWindows: [{ phase: 0.18, width: 0.22 }],
  },
  {
    id: 'long-night',
    name: 'Long night',
    summary: 'A longer eclipse. Make one contact in sunlight; the radio will sink the pack in the dark.',
    orbits: 2,
    eclipse: 0.48,
    contacts: 1,
    photos: 0,
    beaconRequired: true,
    contactS: 5,
    contactWindows: [{ phase: 0.16, width: 0.2 }],
  },
  {
    id: 'photo-pass',
    name: 'Photo pass',
    summary: 'Take two pictures in sunlight and make one radio contact. The camera does not count in eclipse.',
    orbits: 3,
    eclipse: 0.38,
    contacts: 1,
    photos: 2,
    beaconRequired: true,
    contactS: 5,
    contactWindows: [{ phase: 0.22, width: 0.18 }],
  },
  {
    id: 'twilight-survey',
    name: 'Twilight survey',
    summary: 'Two contacts and three sunlit photos, with long nights. Shed the radio after each pass.',
    orbits: 3,
    eclipse: 0.45,
    contacts: 2,
    photos: 3,
    beaconRequired: true,
    contactS: 5,
    contactWindows: [{ phase: 0.14, width: 0.16 }, { phase: 0.36, width: 0.16 }],
  },
];

export function createGame(level, seed = 1) {
  const batteryWh = BATTERY_WH * START_FRACTION;
  return {
    level,
    seed,
    t: 0,
    ended: false,
    won: false,
    message: '',
    batteryWh,
    minBattery: START_FRACTION,
    safeMode: false,
    sunlit: true,
    phase: 0,
    orbit: 1,
    loads: { beacon: true, radio: false, camera: false },
    radioOnS: 0,
    contacts: 0,
    photos: 0,
    cameraOnS: 0,
    beaconOnS: 0,
    contactKey: '',
    inContactWindow: false,
    stars: 0,
  };
}

export function sunlitAt(level, phase) {
  return phase < 1 - level.eclipse;
}

export function inContactWindow(level, phase) {
  return !!contactWindowAt(level, phase);
}

export function contactWindowAt(level, phase) {
  const windows = level.contactWindows ?? [];
  for (let i = 0; i < windows.length; i += 1) {
    const w = windows[i];
    const half = w.width / 2;
    let d = Math.abs(phase - w.phase);
    if (d > 0.5) d = 1 - d;
    if (d <= half) return `${i}@${w.phase}`;
  }
  return '';
}

export function loadWatts(game) {
  if (game.safeMode) return COMPUTER_W;
  let w = COMPUTER_W;
  for (const [id, load] of Object.entries(LOADS)) {
    if (game.loads[id]) w += load.watts;
  }
  return w;
}

export function solarWatts(game) {
  // Safe mode sheds the switched loads but still charges from the panels.
  return game.sunlit ? SOLAR_W : 0;
}

export function setLoad(game, id, on) {
  if (!LOADS[id] || game.ended || game.safeMode) return game;
  game.loads[id] = !!on;
  if (id === 'camera' && !on) game.cameraOnS = 0;
  if (id === 'radio' && !on) game.radioOnS = 0;
  return game;
}

export function recover(game) {
  if (game.ended || !game.safeMode) return game;
  if (game.batteryWh / BATTERY_WH < SAFE_FRACTION + RECOVER_MARGIN) return game;
  game.safeMode = false;
  game.loads = { beacon: true, radio: false, camera: false };
  return game;
}

export function step(game, _input, dt) {
  if (game.ended) return game;
  const duration = game.level.orbits * GAME_ORBIT_S;
  game.t = Math.min(duration, game.t + dt);
  game.phase = (game.t / GAME_ORBIT_S) % 1;
  game.orbit = Math.min(game.level.orbits, Math.floor(game.t / GAME_ORBIT_S) + 1);
  game.sunlit = sunlitAt(game.level, game.phase);
  const key = contactWindowAt(game.level, game.phase);
  game.inContactWindow = !!key;

  const netW = solarWatts(game) - loadWatts(game);
  const scale = (REAL_ORBIT_MIN * 60) / GAME_ORBIT_S;
  game.batteryWh = Math.min(BATTERY_WH, Math.max(0, game.batteryWh + netW * dt / 3600 * scale));
  game.minBattery = Math.min(game.minBattery, game.batteryWh / BATTERY_WH);

  if (game.batteryWh <= 0) {
    game.batteryWh = 0;
    game.ended = true;
    game.won = false;
    game.message = resultMessage(game);
    return game;
  }

  if (game.batteryWh / BATTERY_WH < SAFE_FRACTION && !game.safeMode) {
    game.safeMode = true;
    game.loads = { beacon: false, radio: false, camera: false };
    game.radioOnS = 0;
    game.cameraOnS = 0;
    game.contactKey = '';
  }

  if (!game.safeMode && game.loads.beacon) game.beaconOnS += dt;

  if (!game.safeMode && game.loads.radio && game.inContactWindow) {
    if (game.contactKey !== key) {
      game.contactKey = key;
      game.radioOnS = 0;
    }
    game.radioOnS += dt;
    if (game.radioOnS >= game.level.contactS) {
      game.contacts += 1;
      game.radioOnS = 0;
      game.loads.radio = false;
      game.contactKey = `done:${key}`;
    }
  } else if (!game.inContactWindow) {
    game.radioOnS = 0;
    if (game.contactKey && !String(game.contactKey).startsWith('done:')) game.contactKey = '';
  }

  if (!game.safeMode && game.loads.camera && game.sunlit) {
    game.cameraOnS += dt;
    if (game.cameraOnS >= 2) {
      game.photos += 1;
      game.cameraOnS = 0;
      game.loads.camera = false;
    }
  } else if (!game.loads.camera || !game.sunlit) {
    if (!game.sunlit && game.loads.camera) game.cameraOnS = 0;
  }

  if (game.t >= duration) {
    game.ended = true;
    const beaconOk = !game.level.beaconRequired || game.beaconOnS >= duration * 0.8;
    const ok = beaconOk
      && game.contacts >= game.level.contacts
      && game.photos >= game.level.photos
      && game.minBattery >= SAFE_FRACTION - 1e-9;
    game.won = ok;
    if (ok) {
      const margin = game.minBattery - SAFE_FRACTION;
      game.stars = margin >= 0.15 ? 3 : margin >= 0.08 ? 2 : 1;
    }
    game.message = resultMessage(game);
  }
  return game;
}

export function resultMessage(game) {
  const { level } = game;
  if (game.batteryWh <= 0) return 'The 20 Wh pack hit empty. The CubeSat went silent.';
  if (game.won) {
    const pct = Math.round(game.minBattery * 100);
    return `Lowest charge was ${pct}% on the 20 Wh pack, still above the 20% floor.`;
  }
  if (level.beaconRequired && game.beaconOnS < level.orbits * GAME_ORBIT_S * 0.8) {
    return 'The beacon was off too often, so the ground could not hear you.';
  }
  if (game.contacts < level.contacts) {
    return `You needed ${level.contacts} radio contact${level.contacts === 1 ? '' : 's'} while a station was in view, and got ${game.contacts}.`;
  }
  if (game.photos < level.photos) {
    return `You needed ${level.photos} photo${level.photos === 1 ? '' : 's'} in sunlight, and got ${game.photos}.`;
  }
  return 'The pack dropped through the 20% floor and went to safe mode. Shed the radio in eclipse.';
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}

/**
 * Survey relay team goal for the class room. One station shoots in sunlight;
 * another relays over a ground station: radio on, out of safe mode, and inside
 * a contact window. A radio left on outside contact relays nothing.
 */
export function crewGoal(crew) {
  const shooting = crew.filter(s => s.camera && s.sunlit && !s.safe);
  const relaying = crew.filter(s => s.radio && s.contact === true && !s.safe);
  const paired = shooting.length > 0 && relaying.length > 0
    && (shooting.length + relaying.length > 2 || shooting[0] !== relaying[0]);
  return { shooting, relaying, paired };
}
