// How to play Keep the Lights On, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'start', pic: 'start', title: 'Start an orbit', text: 'Press Start. One 90-minute, 400 km-class orbit plays in 45 seconds. The 20 Wh pack begins at 40%.', keys: ['Start'] },
  { id: 'juggle', pic: 'power', title: 'Juggle the loads', text: 'Keep the 0.25 W beacon on. Turn the 3 W radio on only when a ground station is in view, and the 1.6 W camera only in sunlight. Keys 1, 2 and 3 work too.', keys: ['Beacon', 'Radio', 'Camera'] },
  { id: 'shadow', pic: 'globe', title: 'Shed loads in eclipse', text: 'The 2.4 W solar panel goes dark in eclipse. Sound effects play a falling tone. Below 20%, the CubeSat enters safe mode. Charge, then press Recover.', keys: ['Recover'] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Play with others joins the class room over MoQ. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = '1, 2 and 3 switch the beacon, radio and camera. R recovers from safe mode. Enter starts. P or Esc pauses. M toggles sound effects.';
