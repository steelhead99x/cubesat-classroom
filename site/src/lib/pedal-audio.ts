import { createBrowserAudioContext } from './game-audio';

interface Reading {
  active: boolean;
  level: number;
  offsetKhz: number | null;
  strength: number;
  clipping: boolean;
}

function createVoice(ctx: AudioContext) {
  const mix = ctx.createGain();
  mix.gain.value = 0;
  mix.connect(ctx.destination);

  const carrier = ctx.createOscillator();
  const drive = ctx.createGain();
  const clip = ctx.createWaveShaper();
  // A linear curve inside ±1. Driving past either edge flattens the peaks.
  clip.curve = new Float32Array([-1, 1]);
  const carrierVolume = ctx.createGain();
  carrierVolume.gain.value = 0;
  carrier.connect(drive).connect(clip).connect(carrierVolume).connect(mix);

  const noise = ctx.createBufferSource();
  noise.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1200;
  filter.Q.value = 0.6;
  const noiseVolume = ctx.createGain();
  noiseVolume.gain.value = 0;
  noise.connect(filter).connect(noiseVolume).connect(mix);

  carrier.start();
  noise.start();

  return {
    update({ active, level, offsetKhz, strength, clipping }: Reading) {
      const now = ctx.currentTime;
      const move = (param: AudioParam, value: number) => {
        param.cancelScheduledValues(now);
        param.setTargetAtTime(value, now, 0.02);
      };
      if (offsetKhz !== null) move(carrier.frequency, 620 + 160 * Math.max(-1.5, Math.min(1.5, offsetKhz)));
      move(drive.gain, clipping ? 1.9 : 1);
      move(carrierVolume.gain, offsetKhz === null ? 0 : (clipping ? 0.13 : 0.18) * strength);
      move(noiseVolume.gain, offsetKhz === null ? 0.12 : 0.06 * (1 - strength));
      move(mix.gain, active ? level / 100 : 0);
    },
    close() {
      mix.disconnect();
      carrier.stop();
      noise.stop();
      carrier.disconnect();
      noise.disconnect();
    },
  };
}

export function createPedalAudio() {
  let ctx: AudioContext | null = null;
  let voice: ReturnType<typeof createVoice> | null = null;

  return {
    get enabled() { return voice !== null; },
    start(onFailure: () => void) {
      if (voice) return true;
      ctx ??= createBrowserAudioContext();
      if (!ctx || document.hidden) return false;
      try {
        const next = createVoice(ctx);
        voice = next;
        if (ctx.state !== 'running') {
          void ctx.resume().catch(() => {
            if (voice !== next) return;
            next.close();
            voice = null;
            onFailure();
          });
        }
        return true;
      } catch {
        void ctx.close().catch(() => {});
        ctx = null;
        return false;
      }
    },
    update(reading: Reading) { voice?.update(reading); },
    stop() {
      voice?.close();
      voice = null;
    },
  };
}
