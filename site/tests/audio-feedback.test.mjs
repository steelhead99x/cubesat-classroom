import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const ready = chrome && existsSync(new URL('../dist/index.html', import.meta.url));

async function withSoundPage(instrumentAudio, run) {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  try {
    const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      await page.addInitScript(instrumentAudio);
      await run(page, origin);
    } finally { await browser.close(); }
  } finally { await close(); }
}

test('the pedal audio follows ENGAGE, tuning, LEVEL, and pause', { skip: !ready }, async () => {
  await withSoundPage(() => {
    const Base = AudioContext;
    const connect = AudioNode.prototype.connect;
    window.monitorContexts = 0;
    window.AudioContext = class extends Base {
      constructor() {
        super();
        window.monitorContexts++;
      }
    };
    AudioNode.prototype.connect = function (destination, ...channels) {
      if (!(destination instanceof AudioDestinationNode)) return connect.call(this, destination, ...channels);
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      connect.call(analyser, destination);
      window.monitorReading = () => {
        const time = new Float32Array(analyser.fftSize);
        const spectrum = new Float32Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(time);
        analyser.getFloatFrequencyData(spectrum);
        const hzPerBin = this.context.sampleRate / analyser.fftSize;
        const peak = spectrum.indexOf(Math.max(...spectrum)) * hzPerBin;
        const bandPeak = hz => {
          const bin = Math.round(hz / hzPerBin);
          return Math.max(...spectrum.slice(bin - 2, bin + 3));
        };
        const rms = Math.sqrt(time.reduce((sum, value) => sum + value * value, 0) / time.length);
        return { peak, rms, thirdHarmonic: bandPeak(1860) - bandPeak(620) };
      };
      return connect.call(this, analyser, ...channels);
    };
  }, async (page, origin) => {
    await page.goto(origin + '/#pedal-pass');
    const power = page.getByRole('button', { name: 'Audio monitor', exact: true });
    const engage = page.getByRole('button', { name: 'ENGAGE', exact: true });
    await engage.click();
    assert.equal(await page.evaluate(() => window.monitorContexts), 0, 'ENGAGE alone cannot start audio');
    await power.click();
    assert.equal(await power.getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(() => window.monitorReading().rms > 0.001);
    await page.getByRole('button', { name: 'Tune up', exact: true }).click();
    await page.waitForFunction(() => {
      const { peak, rms } = window.monitorReading();
      return rms > 0.005 && peak > 570 && peak < 670;
    });
    await page.locator('#pedal-pass [data-gain]').fill('16');
    await page.waitForFunction(() => window.monitorReading().thirdHarmonic < -28);
    await page.locator('#pedal-pass [data-gain]').fill('42');
    await page.waitForFunction(() => window.monitorReading().thirdHarmonic > -25);
    await page.locator('#pedal-pass [data-volume]').fill('0');
    const quiet = () => page.waitForFunction(() => window.monitorReading().rms < 0.0001);
    await quiet();
    await page.locator('#pedal-pass [data-volume]').fill('50');
    await engage.click();
    await quiet();
    await engage.click();
    await page.waitForFunction(() => window.monitorReading().rms > 0.005);
    await page.getByRole('button', { name: 'Start a pass', exact: true }).click();
    await page.getByRole('button', { name: 'Pause pass', exact: true }).click();
    await quiet();
    await power.click();
    assert.equal(await power.getAttribute('aria-pressed'), 'false');
  });
});

test('Rockoon sound requires opt-in and pause cancels an active cue', { skip: !ready }, async () => {
  await withSoundPage(() => {
    const Base = AudioContext;
    window.gameAudio = { starts: 0, stops: 0, context: null };
    window.AudioContext = class extends Base {
      constructor() {
        super();
        window.gameAudio.context = this;
      }
      createOscillator() {
        const node = super.createOscillator();
        const start = node.start.bind(node);
        const stop = node.stop.bind(node);
        node.start = (...args) => { window.gameAudio.starts++; start(...args); };
        // Keep the cue playing until the UI explicitly stops it.
        node.stop = (...args) => {
          window.gameAudio.stops++;
          if (args.length === 0) stop();
        };
        return node;
      }
    };
  }, async (page, origin) => {
    await page.goto(origin + '/games/rockoon-wars/');
    const sound = page.getByRole('button', { name: 'Sound effects', exact: true });
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.gameAudio.context), null);
    await sound.click();
    await page.waitForFunction(() => window.gameAudio.context?.state === 'running');
    await page.getByRole('button', { name: 'Launch balloon' }).click();
    const started = await page.evaluate(() => window.gameAudio.starts);
    assert.ok(started >= 1);
    await page.locator('[data-pause]').click();
    const { starts, stops } = await page.evaluate(() => window.gameAudio);
    assert.ok(stops > starts, 'pausing stops a cue early');
    await sound.click();
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  });
});
