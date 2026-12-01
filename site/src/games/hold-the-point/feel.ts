import { createGameAudio } from '../../lib/game-audio';

export function createFeel() {
  const audio = createGameAudio();
  const { tone } = audio;
  const pulse = (pattern: number | number[]) => {
    if (!audio.muted && !document.hidden) navigator.vibrate?.(pattern);
  };
  function stop() {
    audio.stop();
    if (!audio.muted) navigator.vibrate?.(0);
  }

  return {
    get muted() { return audio.muted; },
    setMuted(next: boolean) {
      if (next) stop();
      audio.setMuted(next);
    },
    unlock: audio.unlock,
    stop,
    enabled() { tone(600, 0.08, 'sine', 0.035); },
    start() { tone(460, 0.09); tone(600, 0.14, 'sine', 0.045, 0.08); },
    window() { tone(650, 0.08); tone(650, 0.10, 'sine', 0.04, 0.12); },
    acquire() { tone(620, 0.09, 'sine', 0.05, 0, 960); pulse(20); },
    drift() { tone(430, 0.17, 'triangle', 0.035, 0, 250); },
    saturation() { tone(230, 0.24, 'triangle', 0.055); tone(230, 0.19, 'triangle', 0.045, 0.23); pulse([40, 40, 80]); },
    success() { tone(523, 0.12); tone(659, 0.14, 'sine', 0.05, 0.1); tone(784, 0.22, 'sine', 0.05, 0.22); pulse([15, 20, 15]); },
    fail() { tone(220, 0.2, 'triangle', 0.06); tone(140, 0.35, 'triangle', 0.06, 0.12); pulse([50, 40, 80]); },
  };
}
