// How to play Read the Beacon, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'start', pic: 'start', title: 'Start the pass', text: 'Press Start. The satellite comes over the horizon and frames begin to stream. You have only a short window on each one.', keys: ['Start'] },
  { id: 'keep', pic: 'check', title: 'Keep a good frame', text: 'When you trust the CRC, press Keep (K). A good frame goes in the log and your combo grows.', keys: ['Keep', 'K'] },
  { id: 'drop', pic: 'signal', title: 'Drop a broken frame', text: 'If a bit has flipped, the CRC fails. Press Drop (D). Do not keep a broken frame just to fill the log.', keys: ['Drop', 'D'] },
  { id: 'repeat', pic: 'transmit', title: 'Spend a repeat carefully', text: 'Repeat (R) asks the CubeSat for a clean copy of the current frame. It costs time and you only have a few.', keys: ['Repeat', 'R'] },
  { id: 'log', pic: 'trophy', title: 'Fill the log before loss of signal', text: 'Each pass has a target number of good frames. A wrong keep, a dropped good frame or a timeout can lose the pass.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Stations are anonymous call signs. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

export const KEYS = 'K keeps, D drops, R asks for a repeat, P pauses, M toggles sound.';
