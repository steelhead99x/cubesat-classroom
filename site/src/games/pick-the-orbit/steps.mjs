// How to play Pick the Orbit, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'level', pic: 'levels', title: 'Pick a mission', text: 'Start with level 1, Frequent contact. A star on a mission unlocks the next one.', keys: ['1 Frequent contact'] },
  { id: 'start', pic: 'start', title: 'Press Start', text: 'Press Start, or the Enter key. Read the mission card, then move the sliders.', keys: ['Start'] },
  { id: 'altitude', pic: 'satellite', title: 'Set the altitude', text: 'A lower orbit is faster, so you get more passes a day, but a longer share of each orbit is in Earth’s shadow.', keys: ['Altitude'] },
  { id: 'inclination', pic: 'globe', title: 'Set the inclination', text: 'Inclination is how far the orbit is tilted from the equator. A 90° orbit flies over the poles. Inclination does not change the period.', keys: ['Inclination'] },
  { id: 'readout', pic: 'clock', title: 'Read the numbers', text: 'Watch period, passes per day, eclipse fraction and the highest latitude the CubeSat flies over.', keys: [] },
  { id: 'confirm', pic: 'check', title: 'Lock in the orbit', text: 'When the numbers fit the mission, press Confirm. You can try again if it misses.', keys: ['Confirm'] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Your telemetry is published on a station track. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = 'Up and Down change altitude. Left and Right change inclination. Enter starts, or confirms once you are flying. P or Esc pauses.';
