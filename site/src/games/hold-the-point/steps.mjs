// How to play Hold the Point, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'level', pic: 'levels', title: 'Pick a level', text: 'Start with level 1, Settle. A star on a level unlocks the next one.', keys: ['1 Settle'] },
  { id: 'start', pic: 'start', title: 'Press Start', text: 'Press Start, or the Enter key. The CubeSat begins a little off its pointing target.', keys: ['Start'] },
  { id: 'nudge', pic: 'aim', title: 'Nudge the wheel', text: 'Press Left or Right to spin the reaction wheel the other way. Coast when the error is small. Arrow keys and A and D work too.', keys: ['Left', 'Coast', 'Right'] },
  { id: 'limit', pic: 'satellite', title: 'Stay inside the limit', text: 'During the contact window you score time only while the pointing error is inside 8°.', keys: [] },
  { id: 'wheel', pic: 'power', title: 'Watch the wheel', text: 'If the wheel fills up it can no longer add torque in that direction. Pulse, then coast, so you have room left.', keys: [] },
  { id: 'stars', pic: 'trophy', title: 'Hold long enough', text: 'Collect the hold time the level asks for before the clock runs out.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Your telemetry is published on a station track. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = 'Left arrow or A nudges left. Right arrow or D nudges right. Down arrow or S coasts. Enter starts. P or Esc pauses.';
