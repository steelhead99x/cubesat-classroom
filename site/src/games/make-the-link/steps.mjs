// How to play Make the Link, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'level', pic: 'levels', title: 'Pick a level', text: 'Start with level 1, Overhead pass. A star on a level unlocks the next one.', keys: ['1 Overhead pass'] },
  { id: 'start', pic: 'start', title: 'Press Start', text: 'Press Start, or the Enter key. A 50-second pass begins, with the CubeSat rising on the left.', keys: ['Start'] },
  { id: 'range', pic: 'satellite', title: 'Watch the range', text: 'The CubeSat is closest when it is high overhead, and farthest when it is low on the horizon. Farther always means a weaker signal.', keys: [] },
  { id: 'power', pic: 'power', title: 'Pick a transmit power', text: '10 mW, 100 mW or 1 W. More power helps when the satellite is far, but Power care asks you not to leave 1 W on the whole time. Keys 1, 2 and 3 work too.', keys: ['10 mW', '100 mW', '1 W'] },
  { id: 'rate', pic: 'signal', title: 'Pick a bitrate', text: 'Slow still works when the signal is weak. Fast needs a stronger signal, but fills the packet count more quickly. Keys 4, 5 and 6 work too.', keys: ['Slow', 'Middle', 'Fast'] },
  { id: 'antenna', pic: 'dish', title: 'Pick a ground antenna when you can', text: 'Some levels lock the antenna. When you can choose, a Yagi or a dish adds gain. Keys 7, 8 and 9 work too.', keys: ['Dipole', 'Yagi', 'Dish'] },
  { id: 'stars', pic: 'trophy', title: 'Catch enough packets', text: 'The signal bar turns green when the link closes. Catch the packets the level asks for before the CubeSat sets.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Your telemetry is published on a station track. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = '1, 2 and 3 pick transmit power. 4, 5 and 6 pick Slow, Middle or Fast. 7, 8 and 9 pick the antenna when the level allows it. Enter starts. P or Esc pauses.';
