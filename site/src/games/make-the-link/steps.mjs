// How to play Make the Link, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'start', pic: 'start', title: 'Start the pass', text: 'Press Start. A 50-second 437 MHz pass begins with the CubeSat rising on the left. Drag the sky, or use the arrow keys, to aim.', keys: ['Start'] },
  { id: 'aim', pic: 'dish', title: 'Stay on the satellite', text: 'A half-wave dipole (2.15 dBi) is wide and forgiving. A classroom Yagi is about 10 dBi with a 28° beam. The dish is about 16 dBi with a 12° beam — miss it and the link drops.', keys: ['Dipole', 'Yagi', 'Dish'] },
  { id: 'budget', pic: 'signal', title: 'Pick power and rate', text: '10 mW, 100 mW or 1 W, and 1200, 9600 or 50 000 bit/s. 9600 bit/s is a common amateur CubeSat downlink. Fast needs a stronger signal. Keys 1–9 work too.', keys: ['10 mW', '100 mW', '1 W'] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Play with others joins the class room over MoQ. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];
export const KEYS = 'Drag the sky or use left and right arrows (or A and D) to aim. 1–3 pick transmit power. 4–6 pick the bitrate. 7–9 pick the antenna when the level allows it. Enter starts. P or Esc pauses. M mutes or unmutes sound.';
