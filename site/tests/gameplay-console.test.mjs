import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const ready = chrome && existsSync(new URL('../dist/games/catch-the-pass/index.html', import.meta.url));

test('Catch the Pass waits for Start and fills a high-density sky canvas', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce' });
    await page.goto(origin + '/games/catch-the-pass/');
    const status = page.locator('[data-pass-status]');
    const progress = page.locator('[data-pass-progress]');
    const control = page.locator('[data-pause]');
    await page.getByText('Press Start when you’re ready to track.', { exact: true }).waitFor();
    await page.waitForFunction(() => {
      const sky = document.querySelector('[data-ctp] .stage canvas');
      return sky.width > sky.clientWidth
        && sky.getContext('2d').getImageData(sky.width - 2, sky.height - 2, 1, 1).data[3] === 255;
    });
    assert.equal(await status.textContent(), 'Ready');
    assert.equal(await progress.getAttribute('value'), '0');

    await control.click();
    await page.waitForFunction(() => document.querySelector('[data-pass-progress]').value > 0);
    await control.click();
    assert.equal(await status.textContent(), 'Paused');
    await page.locator('[data-resume]').click();
    await page.locator('[data-restart]').click();
    assert.equal(await page.locator('[data-log]').textContent(), 'No packets yet.');
    assert.equal(await progress.getAttribute('value'), '0');
    assert.equal(await status.textContent(), 'Get ready');
  } finally {
    await browser.close();
    await close();
  }
});

test('Rockoon Battle shows the turn timer, release phase and last shot in local play', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.goto(origin + '/games/rockoon-wars/');
    await page.getByText('Your turn', { exact: true }).first().waitFor();
    const timer = page.locator('[data-turn-clock]');
    await timer.waitFor();
    assert.match(await timer.textContent(), /^\d+ s$/);
    await page.getByRole('button', { name: 'Launch balloon' }).click();
    await page.getByRole('button', { name: 'Release rocket' }).click();
    await page.locator('[data-last-shot]').waitFor();
    assert.match(await page.locator('[data-last-shot]').textContent(), /points?\.|Missed the target/);
    assert.equal(await page.locator('[data-rw]').getAttribute('data-turns'), '1');
  } finally {
    await browser.close();
    await close();
  }
});
