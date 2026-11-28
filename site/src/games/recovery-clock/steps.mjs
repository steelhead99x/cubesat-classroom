// How to play Recovery Clock, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'launch', pic: 'rocket', title: 'Launch', text: 'Press Launch. The motor burns for about 1 to 2 seconds, then the rocket coasts up. Near the top, the motor’s ejection charge pushes the chute out, still wrapped.', keys: ['Launch', 'Enter'] },
  { id: 'open', pic: 'check', title: 'Open the chute', text: 'Once you see “Chute out”, tap the sky, press Open chute or the Space bar. The chute opens in about half a second and slows the rocket to a few metres a second.', keys: ['Open chute', 'Space'] },
  { id: 'wind', pic: 'wind', title: 'Beat the wind', text: 'The longer the rocket hangs under the chute, the further the wind carries it. Open high and it drifts into the trees. Open too low and it hits the ground hard.', keys: [] },
  { id: 'setup', pic: 'aim', title: 'Set up before launch', text: 'On windy levels, tilt the launch rod into the wind (the safety code allows up to 30°) and pick a chute size. A bigger chute lands softer but drifts further.', keys: ['Rod tilt', 'Chute', 'T', 'C'] },
  { id: 'score', pic: 'trophy', title: 'Land in the flags', text: 'A safe landing is at or under 4.6 m/s, and anything over 6 m/s breaks the rocket. Land inside the flags for 2 stars and in the centre ring for 3.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Time a real launch', text: 'At a real launch, press Play with others. One observer opens a round and the crew predicts how long the rocket will spend under its chute. The observer times it from opening to touchdown and shares the time.', keys: ['Play with others'] },
];

export const KEYS = 'Enter launches. Space or O opens the chute. T changes the rod tilt and C changes the chute before launch. P or Esc pauses. M turns sound on or off.';
