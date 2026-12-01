// How to play Pick the Orbit, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'start', pic: 'start', title: 'Open the mission', text: 'Pick a mission. It starts right away, and its brief shows under the globe until you move the orbit. Later missions give you a launch window.', keys: [] },
  { id: 'place', pic: 'satellite', title: 'Place the orbit', text: 'Drag the gold handle to tilt inclination. Drag the orbit line to raise or lower altitude. Drag the Earth to slide the ground track. The + and − buttons do the same.', keys: ['↑', '↓', '←', '→'] },
  { id: 'track', pic: 'globe', title: 'Watch the ground track', text: 'The line on Earth is one day of ground track. It must cross every named target. Sound effects play a rising note when the orbit meets all the checks.', keys: [] },
  { id: 'launch', pic: 'check', title: 'Launch', text: 'When the track is on target, press Launch or Enter. After launch the orbit is frozen and you see whether the mission holds.', keys: ['Launch', 'Enter'] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Stations are anonymous call signs. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

export const KEYS = 'Arrow keys change altitude and inclination, [ and ] slide the ground track, Enter launches, M toggles sound effects.';
