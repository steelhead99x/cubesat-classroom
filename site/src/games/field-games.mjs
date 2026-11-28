export const FIELD_GAMES = [
  { id: 'recovery-clock', name: 'Recovery Clock', patch: 'recovery', unit: 'seconds', max: 3600, tolerance: 3, page: true,
    mode: 'Solo levels, or time a real launch with your crew', time: 'About 1 minute per flight',
    brief: 'Launch a model rocket, open its chute at the right moment and land it in the flags before the wind carries it into the trees.' },
  { id: 'balloon-watch', name: 'Balloon Watch', patch: 'balloon', unit: 'hPa', max: 1100, tolerance: 5,
    brief: 'Read the balloon’s current pressure aloud. Predict its next pressure reading, then compare with the barometer one minute later.' },
  { id: 'swarm-count', name: 'Swarm Count', patch: 'swarm', unit: 'drones', max: 100, tolerance: 0,
    brief: 'Predict how many nano drones will be airborne at the next ten-second count. One observer counts from the ground while the crew makes its predictions.' },
];
