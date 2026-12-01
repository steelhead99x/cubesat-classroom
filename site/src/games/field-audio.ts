import { createGameAudio } from '../lib/game-audio';
import { icon } from './icons.mjs';

export function bindFieldAudio(root: HTMLElement, onMute?: () => void) {
  const audio = createGameAudio();
  const button = root.querySelector<HTMLButtonElement>('[data-mute]');
  const iconSlot = button?.querySelector('[data-sound-icon]');
  function toggle() {
    audio.setMuted(!audio.muted);
    button?.setAttribute('aria-pressed', String(!audio.muted));
    if (iconSlot) iconSlot.innerHTML = icon(audio.muted ? 'sound-off' : 'sound-on', 18);
    if (audio.muted) onMute?.();
    else audio.tone(560, 0.07, 'sine', 0.035);
  }
  button?.addEventListener('click', toggle);
  return { audio, toggle };
}
