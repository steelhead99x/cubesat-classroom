// How to play Rockoon Battle. These steps feed the ? help overlay. The page no longer
// shows a 6-step card grid; play starts on the hillside.
export const STEPS = [
  { id: 'players', pic: 'crew', title: 'Pick your crews', text: 'Press “Play on this computer” and choose 2, 3 or 4 players. To play with friends on other screens, press “Play online” and share the 5-letter room code.', keys: ['Play on this computer', '2', '3', '4'] },
  { id: 'shop', pic: 'crate', title: 'Choose your rockets', text: 'Use the free Scout or spend credits on a rocket that changes the hillside differently. Press Done when your crew is ready.', keys: ['Buy', 'Done'] },
  { id: 'wind', pic: 'wind', title: 'Check the wind', text: 'The wind arrow shows which way the balloon and rocket will drift in the game.', keys: ['Wind →'] },
  { id: 'aim', pic: 'aim', title: 'Pick a target', text: 'Aim at another crew’s balloon or the ground near its pad. Drag to aim or use ◀ and ▶. The dots show the start of the shot.', keys: ['◀', '▶'] },
  { id: 'power', pic: 'power', title: 'Set the power', text: 'Drag farther for more power, or press − and +. More power flies higher and farther.', keys: ['−', '+'] },
  { id: 'launch', pic: 'rocket', title: 'Lift off, then release', text: 'Press Launch balloon. When the marker reaches the green center, press Release rocket.', keys: ['Launch balloon', 'Release rocket'] },
  { id: 'score', pic: 'trophy', title: 'Reach exactly zero', text: 'Each crew starts at 501. A balloon hit takes off 40 points, or 60 at the center. A ground scan near another crew’s pad takes off 1–20. The first crew to reach exactly zero wins. If you go below zero, the shot busts and your balance stays the same.', keys: [] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = 'Left and Right arrows aim. Up and Down set the power (Shift moves by 5). Q and E change the rocket. Space or Enter launches the balloon, then releases the rocket. P pauses. M turns sound on.';
