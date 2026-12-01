import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { FIELD_PRACTICE } from '../src/games/field-games.mjs';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const built = existsSync(new URL('../dist/index.html', import.meta.url));
const skip = !built || !chrome ? 'needs npm run build and Chrome' : false;

test('field games play cues only after opt-in and cancel them on mute or pause', { skip }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.addInitScript(() => {
      const tally = { contexts: 0, starts: 0, cancellations: 0 };
      window.soundTally = tally;
      const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      const node = () => ({
        frequency: param, gain: param,
        start() { tally.starts++; },
        stop(at) { if (at === undefined) tally.cancellations++; },
        connect(next) { return next; },
        disconnect() {},
      });
      window.AudioContext = class {
        state = 'running';
        currentTime = 1;
        sampleRate = 32000;
        destination = {};
        constructor() { tally.contexts++; }
        createOscillator() { return node(); }
        createGain() { return node(); }
        createBufferSource() { return node(); }
        createBuffer(channels, samples) { return { getChannelData: () => new Float32Array(samples) }; }
      };
    });

    const tally = () => page.evaluate(() => window.soundTally);
    const toggle = page.getByRole('button', { name: 'Sound effects', exact: true });
    async function solveDeskRound(slug, round) {
      await page.locator('[data-practice]').click();
      const predict = page.locator('[data-predict]');
      await predict.locator('input').fill(String(FIELD_PRACTICE[slug][round].reading));
      await predict.locator('button').click();
      const before = await tally();
      await page.locator('[data-reveal]').click();
      assert.equal(await page.locator('[data-result]').innerText(), 'Exact match.');
      return (await tally()).starts - before.starts;
    }

    for (const slug of ['balloon-watch', 'swarm-count']) {
      await page.goto(`${origin}/games/${slug}/`);
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.equal(await solveDeskRound(slug, 0), 0);
      assert.deepEqual(await tally(), { contexts: 0, starts: 0, cancellations: 0 });

      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
      assert.ok(await solveDeskRound(slug, 1) > 0, 'the reveal plays a result cue');
      const beforeMute = await tally();
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.ok((await tally()).cancellations > beforeMute.cancellations);
      await page.locator('[data-open]').click();
      assert.equal((await tally()).starts, beforeMute.starts);
    }

    await page.goto(`${origin}/games/recovery-clock/`);
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await toggle.click();
    const beforeLaunch = (await tally()).starts;
    const play = page.locator('[data-pause]');
    await play.click();
    await page.waitForFunction(before => window.soundTally.starts > before, beforeLaunch);
    const beforePause = (await tally()).cancellations;
    await play.click();
    assert.match(await page.locator('[data-overlay]').innerText(), /Paused/);
    assert.ok((await tally()).cancellations > beforePause);
  } finally {
    await browser?.close();
    await close();
  }
});
