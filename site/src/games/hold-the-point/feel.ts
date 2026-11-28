// Tiny WebAudio + haptic helper. Starts muted. The AudioContext is created on
// the first unmute or the first user gesture that asks for sound.

export type Feel = ReturnType<typeof createFeel>;

export function createFeel(storageKey: string) {
  let muted = true;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === '0') muted = false;
    if (saved === '1') muted = true;
  } catch { /* private mode */ }
  let ctx: AudioContext | null = null;

  function context() {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    return ctx;
  }

  function persist() {
    try { localStorage.setItem(storageKey, muted ? '1' : '0'); } catch { /* private mode */ }
  }

  function tone(freq: number, dur: number, type: OscillatorType, gain = 0.05, at = 0) {
    if (muted) return;
    const ac = context();
    if (!ac) return;
    void ac.resume();
    const t0 = ac.currentTime + at;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function pulse(pattern: number | number[]) {
    if (muted) return;
    try { navigator.vibrate?.(pattern); } catch { /* no haptic */ }
  }

  return {
    get muted() { return muted; },
    setMuted(next: boolean) {
      muted = next;
      persist();
      if (muted) { try { void ctx?.suspend(); } catch { /* ignore */ } }
      else { const ac = context(); if (ac) void ac.resume(); }
    },
    unlock() { if (!muted) context(); },
    tap() { tone(520, 0.05, 'square', 0.03); pulse(12); },
    sunlight() { tone(660, 0.18, 'sine', 0.04); tone(990, 0.18, 'sine', 0.02, 0.04); },
    eclipse() { tone(180, 0.28, 'triangle', 0.05); pulse(30); },
    contact() { tone(880, 0.09, 'square', 0.05); tone(1170, 0.12, 'square', 0.04, 0.08); pulse([20, 30, 20]); },
    photo() { tone(1400, 0.06, 'square', 0.05); pulse(15); },
    warn() { tone(240, 0.2, 'sawtooth', 0.05); pulse(40); },
    safe() { tone(140, 0.4, 'sawtooth', 0.06); pulse([40, 40, 80]); },
    success() { tone(523, 0.12, 'sine', 0.05); tone(659, 0.14, 'sine', 0.05, 0.1); tone(784, 0.22, 'sine', 0.05, 0.22); pulse([15, 20, 15]); },
    fail() { tone(220, 0.2, 'triangle', 0.06); tone(140, 0.35, 'triangle', 0.06, 0.12); pulse([50, 40, 80]); },
  };
}
