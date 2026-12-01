export function createBrowserAudioContext(): AudioContext | null {
  const legacy = window as Window & { webkitAudioContext?: typeof AudioContext };
  const Context = window.AudioContext ?? legacy.webkitAudioContext;
  try { return Context ? new Context() : null; } catch { return null; }
}

// Cues are scheduled on the audio clock so pause and mute can cancel them, including the
// notes that haven't started yet. Only a user's sound control can create or resume audio.
export function createGameAudio() {
  let ctx: AudioContext | null = null;
  let muted = true;
  const playing = new Map<AudioScheduledSourceNode, GainNode>();

  function release(source: AudioScheduledSourceNode, gain: GainNode) {
    playing.delete(source);
    source.disconnect();
    gain.disconnect();
  }

  function stop() {
    for (const [source, gain] of playing) {
      source.onended = null;
      source.stop();
      release(source, gain);
    }
  }

  function unlock() {
    if (muted || document.hidden) return;
    ctx ??= createBrowserAudioContext();
    if (ctx?.state !== 'running') void ctx?.resume().catch(() => {});
  }

  function schedule(ac: AudioContext, source: AudioScheduledSourceNode, dur: number, level: number, at: number) {
    const start = ac.currentTime + at;
    const gain = ac.createGain();
    const quiet = 0.0001;
    gain.gain.setValueAtTime(quiet, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(quiet, Math.min(level, 0.16)), start + Math.min(0.015, dur / 3));
    gain.gain.exponentialRampToValueAtTime(quiet, start + dur);
    source.connect(gain).connect(ac.destination);
    playing.set(source, gain);
    source.onended = () => release(source, gain);
    source.start(start);
    source.stop(start + dur + 0.01);
  }

  function running() {
    return !muted && !document.hidden && ctx?.state === 'running' ? ctx : null;
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);

  return {
    get muted() { return muted; },
    setMuted(next: boolean) {
      muted = next;
      if (muted) stop();
      else {
        unlock();
        if (!ctx) muted = true;
      }
    },
    unlock,
    stop,
    tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.05, at = 0, slideTo?: number) {
      const ac = running();
      if (!ac) return;
      const osc = ac.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime + at);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + at + dur);
      schedule(ac, osc, dur, gain, at);
    },
    noise(dur: number, gain = 0.04, at = 0) {
      const ac = running();
      if (!ac) return;
      const source = ac.createBufferSource();
      source.buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
      const data = source.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      schedule(ac, source, dur, gain, at);
    },
  };
}
