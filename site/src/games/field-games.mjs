export const FIELD_GAMES = [
  { id: 'recovery-clock', name: 'Recovery Clock', patch: 'recovery', unit: 'seconds', max: 3600, tolerance: 3, page: true,
    mode: 'Solo levels, or time a real launch with your crew', time: 'About 1 minute per flight',
    brief: 'Open your model rocket’s parachute and land inside the flags.' },
  { id: 'balloon-watch', name: 'Balloon Watch', patch: 'balloon', unit: 'hPa', max: 1100, tolerance: 5,
    brief: 'Read the balloon’s air pressure. Guess what it will be in one minute, then check the sensor.' },
  { id: 'swarm-count', name: 'Swarm Count', patch: 'swarm', unit: 'drones', max: 100, tolerance: 0,
    brief: 'Guess how many small drones will be in the air in ten seconds. Then compare with the observer’s count.' },
];

// Sample observations for local desk rounds. They are never sent to a crew.
export const FIELD_PRACTICE = {
  'balloon-watch': [
    { preview: [1005, 1000], reading: 995 },
    { preview: [984, 991], reading: 997 },
    { preview: [1015, 1014], reading: 1014 },
  ],
  'swarm-count': [
    { preview: [3, 5], reading: 7 },
    { preview: [8, 6], reading: 5 },
    { preview: [4, 4], reading: 4 },
  ],
};

const pressureBytes = 2_000_000;
export function latestPressure(text) {
  if (text.length > pressureBytes) return null;
  const rows = text.trim().split(/\r?\n/);
  if (rows.length < 2) return null;
  const headers = rows[0].split(',').map(column => column.trim());
  const last = rows.at(-1).split(',');
  const pa = Number(last[headers.indexOf('pressure_pa')]);
  return last[headers.indexOf('status')]?.trim() === 'ok' && pa > 0 && pa <= 110000
    ? Math.round(pa / 100) : null;
}

export { pressureBytes };
