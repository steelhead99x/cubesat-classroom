import { createGameAudio } from '../../lib/game-audio';
import { icon } from '../icons.mjs';

export type Cue = 'lift' | 'ready' | 'release' | 'impact' | 'turn' | 'point' | 'bust' | 'checkout';

export function createRockoonSound(button: HTMLButtonElement) {
  const audio = createGameAudio();
  const effects: Record<Cue, () => void> = {
    lift: () => audio.tone(220, 0.34, 'triangle', 0.045, 0, 420),
    ready: () => { audio.tone(659, 0.08); audio.tone(880, 0.12, 'sine', 0.05, 0.09); },
    release: () => audio.tone(460, 0.2, 'triangle', 0.065, 0, 190),
    impact: () => { audio.tone(115, 0.2, 'triangle', 0.05, 0, 55); audio.noise(0.2, 0.055); },
    turn: () => audio.tone(520, 0.15, 'sine', 0.047, 0, 700),
    point: () => audio.tone(784, 0.18),
    bust: () => audio.tone(330, 0.18, 'triangle', 0.04, 0, 196),
    checkout: () => {
      audio.tone(660, 0.13);
      audio.tone(880, 0.15, 'sine', 0.05, 0.09);
      audio.tone(1108, 0.25, 'sine', 0.045, 0.2);
    },
  };
  function toggle() {
    audio.setMuted(!audio.muted);
    button.setAttribute('aria-pressed', String(!audio.muted));
    button.title = `Sound effects ${audio.muted ? 'off' : 'on'} (M)`;
    button.innerHTML = icon(audio.muted ? 'sound-off' : 'sound-on');
  }
  button.addEventListener('click', event => { if (event.isTrusted) toggle(); });
  return { toggle, stop: audio.stop, cue: (name: Cue) => effects[name]() };
}
