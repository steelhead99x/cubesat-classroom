// How to play Keep the Lights On, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'level', pic: 'levels', title: 'Pick a level', text: 'Start with level 1, Quiet orbit. A star on a level unlocks the next one.', keys: ['1 Quiet orbit'] },
  { id: 'start', pic: 'start', title: 'Press Start', text: 'Press Start, or the Enter key. Time is sped up: one 90-minute orbit plays in 45 seconds.', keys: ['Start'] },
  { id: 'sun', pic: 'globe', title: 'Watch sun and shadow', text: 'The CubeSat charges only in sunlight. When it flies into Earth’s shadow, every load comes from the battery.', keys: [] },
  { id: 'loads', pic: 'power', title: 'Switch the loads', text: 'Leave the beacon on so the ground can hear you. Turn the radio and camera on only when you need them. Keys 1, 2 and 3 work too.', keys: ['Beacon', 'Radio', 'Camera'] },
  { id: 'battery', pic: 'battery', title: 'Stay above the floor', text: 'If the battery falls below 20%, the CubeSat enters safe mode and all loads switch off. Charge back up, then press Recover.', keys: ['Recover'] },
  { id: 'goals', pic: 'trophy', title: 'Finish the goals', text: 'Complete the contacts and photos the level asks for, and finish every orbit with the battery still above the safe-mode floor.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Your telemetry is published on a station track. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = '1, 2 and 3 switch the beacon, radio and camera. R recovers from safe mode. Enter starts. P or Esc pauses.';
