export const FIELD_GAMES = [
  { id: 'recovery-clock', name: 'Recovery Clock', patch: 'recovery', unit: 'seconds', max: 3600, tolerance: 3, page: true,
    mode: 'Solo levels, or time a real launch with your crew', time: 'About 1 minute per flight',
    brief: 'Open your model rocket’s parachute and land inside the flags.' },
  { id: 'balloon-watch', name: 'Balloon Watch', patch: 'balloon', unit: 'hPa', max: 1100, tolerance: 5,
    brief: 'Read the balloon’s air pressure. Guess what it will be in one minute, then check the sensor.' },
  { id: 'swarm-count', name: 'Swarm Count', patch: 'swarm', unit: 'drones', max: 100, tolerance: 0,
    brief: 'Guess how many small drones will be in the air in ten seconds. Then compare with the observer’s count.' },
];
