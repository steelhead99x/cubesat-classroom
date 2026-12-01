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
    start() { tone(440, 0.1, 'sine'); tone(620, 0.15, 'sine', 0.04, 0.08); },
    load(on: boolean) { tone(on ? 520 : 340, 0.07, 'triangle', 0.035); pulse(12); },
    sunlight() { tone(500, 0.22, 'sine', 0.05, 0, 760); },
    eclipse() { tone(430, 0.26, 'triangle', 0.04, 0, 210); pulse(30); },
    window() { tone(670, 0.08); tone(670, 0.09, 'sine', 0.045, 0.13); },
    contact() { tone(880, 0.09); tone(1170, 0.12, 'sine', 0.05, 0.09); pulse([20, 30, 20]); },
    photo() { audio.noise(0.09, 0.027); tone(980, 0.055, 'sine', 0.028); pulse(15); },
    low() { tone(300, 0.15, 'triangle', 0.05, 0, 250); },
    safe() { tone(250, 0.23, 'triangle', 0.06); tone(150, 0.26, 'triangle', 0.055, 0.22); pulse([40, 40, 80]); },
    recover() { tone(330, 0.10); tone(520, 0.16, 'sine', 0.05, 0.09); },
    success() { tone(523, 0.12); tone(659, 0.14, 'sine', 0.05, 0.1); tone(784, 0.22, 'sine', 0.05, 0.22); pulse([15, 20, 15]); },
    fail() { tone(220, 0.2, 'triangle', 0.06); tone(140, 0.35, 'triangle', 0.06, 0.12); pulse([50, 40, 80]); },
  };
}
