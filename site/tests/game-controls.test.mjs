import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const games = ['keep-the-lights-on', 'make-the-link', 'hold-the-point',
  'read-the-beacon', 'pick-the-orbit', 'recovery-clock'];
const built = games.every(game => existsSync(new URL(`../dist/games/${game}/index.html`, import.meta.url)));

test('game controls preserve native activation and show the multiplayer board', {
  skip: !built || !chrome ? 'needs npm run build and Chrome' : false,
}, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
    for (const game of games) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5_000);
      await page.route('**/api/games/moq-token', route => route.fulfill({
        status: 503, json: { error: 'Test relay offline.' },
      }));
      await page.goto(`${origin}/games/${game}/`);
      const mute = page.locator('[data-mute]');
      const initial = await mute.getAttribute('aria-pressed');
      await mute.press('Enter');
      assert.notEqual(await mute.getAttribute('aria-pressed'), initial, game);
      await mute.press('Space');
      assert.equal(await mute.getAttribute('aria-pressed'), initial, game);
      assert.equal(await page.locator('[data-class-panel]').isVisible(), false, game);
      const headerLink = page.locator('header a[href]').first();
      await headerLink.press('m');
      assert.equal(await mute.getAttribute('aria-pressed'), initial, game);

      if (game === 'hold-the-point') {
        await page.locator('[data-act=start]').click();
        await page.keyboard.down('ArrowLeft');
        await page.locator('[data-cmd="1"][aria-pressed="true"]').waitFor();
        await page.keyboard.down('ArrowRight');
        await page.locator('[data-cmd="0"][aria-pressed="true"]').waitFor();
        await page.keyboard.up('ArrowRight');
        await page.locator('[data-cmd="1"][aria-pressed="true"]').waitFor();
        await page.keyboard.up('ArrowLeft');
        await page.locator('[data-cmd="0"][aria-pressed="true"]').waitFor();
      }

      await page.locator('[data-mode=live]').press('Enter');
      await page.locator('[data-class-panel]').waitFor();
      await page.getByText(/Test relay offline/).waitFor();
      await page.locator('[data-mode=missions]').press('Enter');
      await page.locator('[data-class-panel]').waitFor({ state: 'hidden' });
      await page.close();
    }

    const catchPage = await browser.newPage();
    catchPage.setDefaultTimeout(5_000);
    await catchPage.goto(origin + '/games/catch-the-pass/');
    const transmitter = catchPage.locator('[data-tx]');
    const wasTransmitting = await transmitter.getAttribute('aria-pressed');
    await catchPage.locator('canvas[aria-describedby="ctp-keys"]').focus();
    await catchPage.keyboard.down('Space');
    const transmitting = await transmitter.getAttribute('aria-pressed');
    assert.notEqual(transmitting, wasTransmitting);
    await catchPage.keyboard.down('Space');
    assert.equal(await transmitter.getAttribute('aria-pressed'), transmitting);
    await catchPage.keyboard.up('Space');
    const sky = catchPage.locator('canvas[aria-describedby="ctp-keys"]');
    const elevation = async () => Number((await sky.getAttribute('aria-label')).match(/Your antenna at elevation (\d+)/)?.[1]);
    const beforeTap = await elevation();
    assert.ok(Number.isFinite(beforeTap));
    const aimUp = catchPage.locator('[data-aim=ArrowUp]');
    // The activation starts and ends in one task, before a game frame can observe the key.
    await aimUp.evaluate(button => {
      button.focus();
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    });
    await catchPage.waitForFunction(before => {
      const label = document.querySelector('canvas[aria-describedby="ctp-keys"]').getAttribute('aria-label');
      return Number(label.match(/Your antenna at elevation (\d+)/)?.[1]) > before;
    }, beforeTap);
    await catchPage.close();

    for (const mode of ['', '?mode=worker']) {
      const rockoon = await browser.newPage();
      rockoon.setDefaultTimeout(5_000);
      await rockoon.addInitScript(() => localStorage.setItem('rockoon-battle:how-to-seen', '1'));
      await rockoon.goto(origin + '/games/rockoon-wars/' + mode);
      if (mode) {
        await rockoon.locator('[data-act=to-local]').click();
        await rockoon.locator('[data-act=local][data-n="2"]').click();
        await rockoon.locator("[data-act=done]").click();
        await rockoon.locator("[data-act=done]").click();
      }
      const launch = rockoon.locator('[data-fire]');
      const adjust = rockoon.locator('[data-adj="angle:1"]');
      const angle = rockoon.locator('[data-angle]');
      await adjust.hover();
      await rockoon.mouse.down();
      const firstAdjustment = await angle.textContent();
      await adjust.dispatchEvent('pointercancel', { pointerId: 999, pointerType: 'touch', bubbles: true });
      await rockoon.waitForFunction(first => document.querySelector('[data-angle]').textContent !== first, firstAdjustment);
      await rockoon.mouse.up();
      await rockoon.locator('[data-fire]:enabled[aria-disabled=false]').waitFor();
      await launch.focus();
      await rockoon.keyboard.down('Enter');
      await rockoon.getByRole('button', { name: 'Release rocket', exact: true }).waitFor();
      await rockoon.keyboard.down('Enter');
      assert.equal(await launch.textContent(), 'Release rocket');
      await rockoon.keyboard.up('Enter');
      await launch.press('Enter');
      await rockoon.getByText('Rocket released', { exact: true }).first().waitFor();
      await rockoon.close();
    }
  } finally {
    await browser?.close();
    await close();
  }
});
