export const FIELD_GAMES = [
  { id: 'recovery-clock', name: 'Recovery Clock', patch: 'recovery', unit: 'seconds', max: 3600, tolerance: 3,
    brief: 'Predict how long a model rocket will spend under its parachute. A field observer times the descent from canopy opening to touchdown.' },
  { id: 'balloon-watch', name: 'Balloon Watch', patch: 'balloon', unit: 'hPa', max: 1100, tolerance: 5,
    brief: 'Read the balloon’s current pressure aloud. Predict its next pressure reading, then compare with the barometer one minute later.' },
  { id: 'swarm-count', name: 'Swarm Count', patch: 'swarm', unit: 'drones', max: 100, tolerance: 0,
    brief: 'Predict how many nano drones will be airborne at the next ten-second count. One observer counts from the ground while the crew makes its predictions.' },
];
