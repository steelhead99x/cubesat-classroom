export const STEPS = [
  { id: 'start', pic: 'start', title: 'Start the run', text: 'Press Start. The CubeSat begins a little off the target. Hold the left or right side of the stage to apply torque, or select Left or Right and then Coast.', keys: ['Start'] },
  { id: 'hold', pic: 'aim', title: 'Stay inside 8°', text: 'You only score hold time while the error is inside 8° and the contact window is open. 8° is a mid-range communications pointing budget.', keys: ['Left', 'Coast', 'Right'] },
  { id: 'wheel', pic: 'power', title: 'Watch the wheel', text: 'The model wheel stores 3.2 mN·m·s. If it fills, the meter turns red and sound effects play two low notes. Pulse, then coast.', keys: [] },
  { id: 'class', pic: 'globe', title: 'Play with others', text: 'Play with others joins the class room over MoQ. If the relay is offline, you can still play on this computer.', keys: ['Play with others'] },
];
export const KEYS = 'Hold the left or right side of the stage. Hold Left arrow or A to turn left, and Right arrow or D to turn right. Release to coast. Down arrow or S coasts. Enter starts. P or Esc pauses. M toggles sound effects.';
