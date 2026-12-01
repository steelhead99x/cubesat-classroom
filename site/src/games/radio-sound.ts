import { createGameAudio } from '../lib/game-audio';
import { icon } from './icons.mjs';

export function createRadioSound(button: HTMLButtonElement, game: HTMLElement) {
  const audio = createGameAudio();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let vibrating = false, onScreen = true;

  function cancelBuzz() {
    if (!vibrating) return;
    vibrating = false;
    try { navigator.vibrate?.(0); } catch { /* no haptics */ }
  }

  function stop() {
    audio.stop();
    cancelBuzz();
  }

  function toggle(event: Event) {
    if (!event.isTrusted) return;
    if (!audio.muted) cancelBuzz();
    audio.setMuted(!audio.muted);
    const on = !audio.muted;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Sound effects on (M)' : 'Sound effects off (M)';
    button.innerHTML = icon(on ? 'sound-on' : 'sound-off', 18);
    if (on) audio.tone(660, 0.08, 'sine', 0.025);
  }

  button.addEventListener('click', toggle);
  const unlock = (event: Event) => { if (event.isTrusted) audio.unlock(); };
  game.addEventListener('pointerdown', unlock);
  game.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelBuzz(); });
  window.addEventListener('pagehide', cancelBuzz);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (!onScreen) stop();
  }).observe(game);

  const tone: typeof audio.tone = (...args) => { if (onScreen) audio.tone(...args); };
  return {
    tone,
    stop,
    toggle,
    buzz(pattern: number | number[]) {
      if (audio.muted || !onScreen || document.hidden || reducedMotion.matches) return;
      try { vibrating = navigator.vibrate?.(pattern) ?? false; } catch { /* no haptics */ }
    },
    result(won: boolean) {
      stop();
      if (won) {
        tone(523, 0.11, 'sine', 0.045);
        tone(659, 0.11, 'sine', 0.045, 0.1);
        tone(784, 0.17, 'sine', 0.05, 0.2);
      } else {
        tone(330, 0.12, 'triangle', 0.035);
        tone(220, 0.2, 'triangle', 0.04, 0.11);
      }
    },
  };
}
