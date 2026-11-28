// Game rules for /games/keep-the-lights-on/. A sped-up 1U CubeSat power budget:
// one 90-minute low-Earth orbit plays in 45 seconds. The numbers are a desk
// model so a class can talk about sun, eclipse, loads and a safe-mode floor.

export const GAME_ORBIT_S = 45;
export const REAL_ORBIT_MIN = 90;
export const BATTERY_WH = 5;
export const SAFE_FRACTION = 0.2;
export const SOLAR_W = 4.2;
export const COMPUTER_W = 0.55;

export const LOADS = {
  beacon: { label: 'Beacon', watts: 0.35, hint: 'A short radio chirp so the ground can hear you. Uses a little power.' },
  radio: { label: 'Radio', watts: 2.4, hint: 'A two-way contact with the ground station. Uses a lot of power.' },
  camera: { label: 'Camera', watts: 1.9, hint: 'Takes one picture while it is on in sunlight.' },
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
    contactS: 8,
  },
  {
    id: 'one-contact',
    name: 'One contact',
    summary: 'Hold a radio contact for a few seconds, then switch the radio off before the battery gets low.',
    orbits: 2,
    eclipse: 0.35,
    contacts: 1,
    photos: 0,
    beaconRequired: true,
    contactS: 8,
  },
  {
    id: 'long-night',
    name: 'Long night',
    summary: 'This orbit has a longer eclipse. Switch the radio off in the dark or the battery will sag.',
    orbits: 2,
    eclipse: 0.48,
    contacts: 1,
    photos: 0,
    beaconRequired: true,
    contactS: 8,
  },
  {
    id: 'photo-pass',
    name: 'Photo pass',
    summary: 'Take two pictures in sunlight. The camera only counts a photo when the sun is on the panels.',
    orbits: 3,
    eclipse: 0.38,
    contacts: 1,
    photos: 2,
    beaconRequired: true,
    contactS: 8,
  },
  {
    id: 'twilight-survey', name: 'Twilight survey',
    summary: 'Bring back three sunlit photos and two radio contacts. Save enough battery for the long nights.',
    orbits: 3, eclipse: 0.45, contacts: 2, photos: 3, beaconRequired: true, contactS: 8,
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
    batteryWh: BATTERY_WH,
    minBattery: 1,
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
    stars: 0,
  };
}

export function sunlitAt(level, phase) {
  return phase < 1 - level.eclipse;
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
  return game.sunlit && !game.safeMode ? SOLAR_W : 0;
}

export function setLoad(game, id, on) {
  if (!LOADS[id] || game.ended || game.safeMode) return game;
  game.loads[id] = !!on;
  if (id === 'camera' && !on) game.cameraOnS = 0;
  return game;
}

export function recover(game) {
  if (game.ended || !game.safeMode) return game;
  if (game.batteryWh / BATTERY_WH < SAFE_FRACTION + 0.05) return game;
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

  const netW = solarWatts(game) - loadWatts(game);
  game.batteryWh = Math.min(BATTERY_WH, Math.max(0, game.batteryWh + netW * dt / 3600 * (REAL_ORBIT_MIN * 60 / GAME_ORBIT_S)));
  game.minBattery = Math.min(game.minBattery, game.batteryWh / BATTERY_WH);

  if (game.batteryWh <= 0) {
    game.batteryWh = 0;
    game.ended = true;
    game.won = false;
    game.message = 'The battery hit empty. The CubeSat went silent.';
    return game;
  }

  if (game.batteryWh / BATTERY_WH < SAFE_FRACTION && !game.safeMode) {
    game.safeMode = true;
    game.loads = { beacon: false, radio: false, camera: false };
    game.radioOnS = 0;
    game.cameraOnS = 0;
  }

  if (!game.safeMode && game.loads.beacon) game.beaconOnS += dt;

  if (!game.safeMode && game.loads.radio) {
    game.radioOnS += dt;
    if (game.radioOnS >= game.level.contactS) {
      game.contacts += 1;
      game.radioOnS = 0;
      game.loads.radio = false;
    }
  } else {
    game.radioOnS = 0;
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
      game.stars = margin >= 0.25 ? 3 : margin >= 0.1 ? 2 : 1;
      game.message = `You finished ${game.level.orbits} orbits with the battery still up.`;
    } else if (!beaconOk) {
      game.message = 'The beacon was off too often, so the ground could not hear you.';
    } else if (game.contacts < game.level.contacts) {
      game.message = `You needed ${game.level.contacts} radio contact${game.level.contacts === 1 ? '' : 's'}, and got ${game.contacts}.`;
    } else if (game.photos < game.level.photos) {
      game.message = `You needed ${game.level.photos} photo${game.level.photos === 1 ? '' : 's'} in sunlight, and got ${game.photos}.`;
    } else {
      game.message = 'The battery dropped into safe mode. Try switching the radio off in the dark.';
    }
  }
  return game;
}

export function starsFor(game) {
  return game.ended && game.won ? game.stars : 0;
}
