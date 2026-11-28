// How to play Read the Beacon, one action per step. `pic` names an icon in ../icons.mjs.
export const STEPS = [
  { id: 'level', pic: 'levels', title: 'Pick a level', text: 'Start with level 1, Clean copy. A star on a level unlocks the next one.', keys: ['1 Clean copy'] },
  { id: 'start', pic: 'start', title: 'Press Start', text: 'Press Start, or the Enter key. A beacon frame appears as seven hex bytes.', keys: ['Start'] },
  { id: 'read', pic: 'packets', title: 'Read the fields', text: 'Each frame has a sync byte, a sequence number, temperature, battery voltage, flags and a CRC. The decoded values show under the bytes.', keys: [] },
  { id: 'crc', pic: 'check', title: 'Trust the CRC', text: 'If the CRC passes, press Accept. If it fails, do not accept the values. A failed CRC means at least one bit is wrong.', keys: ['Accept'] },
  { id: 'retransmit', pic: 'signal', title: 'Ask for a retransmit', text: 'A retransmit gives you a clean copy of the same sequence number. You only have as many as the level allows.', keys: ['Retransmit'] },
  { id: 'repair', pic: 'knob', title: 'Repair a nibble', text: 'Select a hex nibble, then pick a new digit from the pad, until the CRC passes. That is how you fix a frame when retransmits have run out.', keys: ['0–F'] },
  { id: 'stars', pic: 'trophy', title: 'Accept enough frames', text: 'Log the good frames the level asks for before the pass ends. You can skip a frame you cannot fix.', keys: ['Skip'] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Press Play with others to join the class room over MoQ. Your telemetry is published on a station track. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];

/** Keyboard players can do everything above with these keys. */
export const KEYS = 'Enter accepts a good frame. R asks for a retransmit. K skips. Arrow keys move the selected nibble. 0–9 and A–F write a nibble. P or Esc pauses.';
