// The ground track and contact durations are teaching fixtures, not orbital predictions.
export const PASS_SECONDS = 60;
export const CONTACT_SECONDS = 9;
export const STRIP_SECONDS = [2, 4, 3, 4];

export const TARGETS = [
  {
    name: 'Cedar Delta',
    description: 'Trace two outlets across the floodplain.',
    center: 16,
    tolerance: 3,
    required: [0, 2],
    features: ['Outlets', 'Sandbar', 'Main channel', 'Forest edge'],
  },
  {
    name: 'Mirror Lake',
    description: 'Compare the shoreline with the dam.',
    center: 31,
    tolerance: 4,
    required: [1, 2],
    features: ['West ridge', 'Shoreline', 'Dam', 'East slope'],
  },
  {
    name: 'Copper Ridge',
    description: 'Look for erosion crossing a mountain road.',
    center: 46,
    tolerance: 2,
    required: [1, 3],
    features: ['Foothills', 'Erosion scar', 'High crest', 'Road'],
  },
];

export function inFootprint(target, second) {
  return Math.abs(second - target.center) <= target.tolerance;
}

export function sendStrips(queue) {
  let used = 0;
  const received = [];
  for (const strip of queue) {
    const seconds = STRIP_SECONDS[strip];
    if (used + seconds > CONTACT_SECONDS) break;
    used += seconds;
    received.push(strip);
  }
  return { received, used };
}
