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

test('Rockoon Battle keeps the 501 score and two launch phases visible on a phone', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
    for (const suffix of ['', '?mode=worker']) {
      await page.goto(origin + '/games/rockoon-wars/' + suffix);
      if (suffix) {
        await page.getByRole('button', { name: 'Play on this computer' }).click();
        await page.getByRole('button', { name: '2', exact: true }).click();
        await page.locator('[data-act="done"]').click();
        await page.locator('[data-act="done"]').click();
      }
      await page.getByText('Your turn', { exact: true }).first().waitFor();
      const current = page.locator('[data-board] [aria-current="true"]');
      await current.waitFor();
      assert.match(await current.textContent(), /Player 1.*501 left/);
      assert.ok(await page.locator('[data-board]').evaluate(board => {
        const bounds = board.getBoundingClientRect();
        return Array.from(board.children).every(card => {
          const box = card.getBoundingClientRect();
          return box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
        });
      }), 'both crew totals fit in a 320-pixel viewport');
      const timer = page.locator('[data-turn-clock]');
      assert.match(await timer.textContent(), /^\d+ s$/);
      if (!suffix) {
        await page.getByRole('button', { name: 'How to play', exact: true }).click();
        const held = await timer.textContent();
        await page.waitForTimeout(1300);
        assert.equal(await timer.textContent(), held, 'opening Help freezes the local countdown');
        await page.locator('[data-act="howto"]').press('Escape');
        await page.locator('[data-act="howto"]').waitFor({ state: 'hidden' });
      }

      const phase = page.locator('[data-shot-steps] [aria-current="step"]');
      assert.equal(await phase.textContent(), 'Balloon');
      const launch = page.getByRole('button', { name: 'Launch balloon' });
      await launch.focus();
      await page.keyboard.down('Enter');
      await page.locator('[data-lift-progress]').waitFor();
      const release = page.getByRole('button', { name: 'Release rocket' });
      await release.waitFor();
      assert.equal(await phase.textContent(), 'Release');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      assert.equal(await page.locator('[data-rw]').getAttribute('data-turns'), '0', 'held Enter does not release the rocket');
      await page.getByText('Release now', { exact: true }).waitFor();
      await release.click();
      const result = page.locator('[data-last-shot]');
      await result.waitFor();
      assert.match(await result.textContent(), /No score|\b\d+ scored/);
      assert.equal(await page.locator('[data-rw]').getAttribute('data-turns'), '1');
      assert.match(await current.textContent(), /Player 2.*501 left/);
    }
  } finally {
    await browser.close();
    await close();
  }
});

test('Rockoon Battle shows a barometer forecast result in both entry points', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const suffix of ['', '?mode=worker']) {
      await page.goto(origin + '/games/rockoon-wars/' + suffix);
      if (suffix) {
        await page.getByRole('button', { name: 'Got it!' }).click();
        await page.getByRole('button', { name: 'Play on this computer' }).click();
        await page.getByRole('button', { name: '2', exact: true }).click();
        await page.locator('[data-act="done"]').click();
        await page.locator('[data-act="done"]').click();
      }
      await page.getByText('Your turn', { exact: true }).first().waitFor();
      const challenge = page.locator('[data-pressure]');
      await challenge.locator('summary').click();
      await challenge.getByRole('button', { name: '900 hPa or higher' }).click();
      await challenge.locator('[data-forecast-result]').filter({ hasText: /Correct crew forecasts: [01]\/1\./ }).waitFor();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await close();
  }
});
