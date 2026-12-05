import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const ready = chrome && existsSync(new URL('../dist/games/catch-the-pass/index.html', import.meta.url));

test('game shortcuts preserve browser shortcuts and focus outside the game', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto(origin + '/games/pick-the-orbit/');
    const game = page.locator('[data-pto]');
    const shortcuts = await game.evaluate(root => {
      const button = root.querySelector('[data-help]');
      const outside = document.querySelector('h1');
      const send = (target, key, extra = {}) =>
        !target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }));
      return [
        send(outside, 'h'),
        send(button, 'h', { ctrlKey: true }),
        send(button, 'Enter'),
        send(button, 'h'),
      ];
    });
    assert.deepEqual(shortcuts, [false, false, false, true]);
    await game.getByRole('heading', { name: 'How to play', exact: true }).waitFor();
  } finally {
    await browser.close();
    await close();
  }
});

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

    const sky = page.locator('[data-ctp] .stage canvas');
    const transmitter = page.locator('[data-tx]');
    await sky.focus();
    await page.keyboard.down('Space');
    assert.equal(await transmitter.getAttribute('aria-pressed'), 'false');
    await page.keyboard.down('Space');
    assert.equal(await transmitter.getAttribute('aria-pressed'), 'false', 'holding Space does not toggle again');
    await page.keyboard.up('Space');
    await page.keyboard.press('Space');
    assert.equal(await transmitter.getAttribute('aria-pressed'), 'true');

    const aim = page.locator('[data-aim="ArrowUp"]');
    await aim.hover();
    await page.mouse.down();
    assert.equal(await aim.getAttribute('data-held'), 'true');
    await aim.dispatchEvent('pointerup', { pointerId: 99, pointerType: 'touch' });
    assert.equal(await aim.getAttribute('data-held'), 'true', 'another pointer cannot release the aim button');
    await page.mouse.up();
    assert.equal(await aim.getAttribute('data-held'), 'false');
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
      await timer.filter({ hasText: /^\d+ s$/ }).waitFor();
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

test('Balloon Watch plots only revealed desk readings and clears the last point for a new round', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto(origin + '/games/balloon-watch/');
    const practice = page.locator('[data-practice]');
    const points = () => page.locator('[data-trend]').evaluate(line => Array.from(line.points, p => [p.x, p.y]));
    await practice.click();
    const preview = await points();
    const first = parseFloat(await page.locator('[data-sample-first]').textContent());
    const second = parseFloat(await page.locator('[data-sample-second]').textContent());
    const span = Math.max(14, Math.abs(second - first));
    assert.equal(await page.locator('[data-trend-scale]').textContent(),
      `Grid lines (hPa), top to bottom: ${first + span}, ${first}, ${first - span}.`);
    assert.equal(preview.length, 2);
    assert.ok(preview[1][1] > preview[0][1], 'falling pressure moves down the graph');
    await page.locator('[data-predict] input').fill('995');
    await page.locator('[data-predict] button').click();
    assert.deepEqual(await points(), preview);
    await page.locator('[data-reveal]').click();
    const complete = await points();
    assert.equal(complete.length, 3);
    assert.deepEqual(complete.slice(0, 2), preview);
    await practice.click();
    assert.equal((await points()).length, 2);
  } finally {
    await browser.close();
    await close();
  }
});

test('game opening briefs fit their stages on portrait and landscape phones', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    for (const [width, height] of [[390, 844], [568, 320], [667, 375]]) {
      await page.setViewportSize({ width, height });
      for (const game of ['read-the-beacon', 'make-the-link', 'hold-the-point']) {
        await page.goto(origin + '/games/' + game + '/');
        const stage = page.locator('.stage');
        const start = stage.locator('[data-act="start"]');
        await start.waitFor();
        const box = await stage.boundingBox();
        const button = await start.boundingBox();
        assert.ok(button.y >= box.y && button.y + button.height <= box.y + box.height + 1,
          `${game} at ${width}×${height}: the whole Start button fits`);
        assert.ok(await stage.locator('.overlay').evaluate(el => el.scrollHeight <= el.clientHeight + 1),
          `${game} at ${width}×${height}: the briefing fits without inner scrolling`);
        await start.click();
        await start.waitFor({ state: 'hidden' });
      }
    }
  } finally {
    await browser.close();
    await close();
  }
});

test('Rust games start and accept input on desktop and touch layouts, with a Wasm fallback', { skip: !ready }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    for (const device of [
      { viewport: { width: 1280, height: 800 } },
      { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
      { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
      { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    ]) {
      const page = await browser.newPage(device);
      page.setDefaultTimeout(8_000);
      const activate = control => device.hasTouch ? control.tap() : control.click();
      for (const [slug, selector] of [['hold-the-point', '[data-htp]'], ['keep-the-lights-on', '[data-ktlo]']]) {
        await page.goto(origin + '/games/' + slug + '/');
        const game = page.locator(selector);
        await game.and(page.locator('[data-engine-ready="bevy"]')).waitFor();
        await activate(game.locator('[data-act="start"]'));
        assert.equal(await game.getAttribute('data-engine'), 'bevy');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

        if (slug === 'hold-the-point') {
          const left = game.locator('[data-cmd="1"]');
          if (device.hasTouch) {
            await left.scrollIntoViewIfNeeded();
            const box = await left.boundingBox();
            const touch = await page.context().newCDPSession(page);
            await touch.send('Input.dispatchTouchEvent', {
              type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
            });
            await page.waitForFunction(() => parseInt(document.querySelector('[data-wheel-load]').textContent, 10) > 0);
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await touch.detach();
          } else {
            await left.hover();
            await page.mouse.down();
            await page.waitForFunction(() => parseInt(document.querySelector('[data-wheel-load]').textContent, 10) > 0);
            await page.mouse.up();
          }
          assert.equal(await left.getAttribute('aria-pressed'), 'false');
        } else {
          const camera = game.locator('[data-load="camera"]');
          await activate(camera);
          assert.equal(await camera.getAttribute('aria-pressed'), 'true');
          await activate(camera);
          assert.equal(await camera.getAttribute('aria-pressed'), 'false');
        }
      }
      await page.close();
    }
    for (const unavailable of ['network', 'missing exports']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(8_000);
      await page.route('**/*.wasm', route => unavailable === 'network' ? route.abort() : route.fulfill({
        contentType: 'application/wasm',
        body: Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]), // A valid module with no exports.
      }));
      for (const [slug, selector] of [['hold-the-point', '[data-htp]'], ['keep-the-lights-on', '[data-ktlo]']]) {
        await page.goto(origin + '/games/' + slug + '/');
        const game = page.locator(selector);
        await game.and(page.locator('[data-engine-ready="browser"]')).waitFor();
        await game.locator('[data-act="start"]').click();
        assert.equal(await game.getAttribute('data-engine'), 'browser');
      }
      await page.close();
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
