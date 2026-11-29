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

        await page.locator('svg[data-stage]').hover({ position: { x: 10, y: 30 } });
        await page.mouse.down();
        await page.locator('[data-cmd="1"][aria-pressed="true"]').waitFor();
        await page.keyboard.press('p');
        await page.locator('[data-cmd="0"][aria-pressed="true"]').waitFor();
        await page.mouse.up();
        await page.locator('[data-pause]').click();
      }

      if (game !== 'pick-the-orbit') {
        const pause = page.locator('[data-pause]');
        if (await pause.textContent() === 'Start') await pause.click();
        assert.equal(await pause.textContent(), 'Pause', game);
        await pause.click();
        assert.equal(await pause.textContent(), 'Resume', game);
        await page.locator('[data-help]').click();
        assert.equal(await pause.textContent(), 'Close help', game);
        if (game === 'make-the-link') {
          const highPower = page.locator('[data-power="30"]');
          assert.equal(await highPower.isDisabled(), true);
          await pause.press('3');
          assert.equal(await highPower.getAttribute('aria-pressed'), 'false');
        }
        if (game === 'hold-the-point') assert.equal(await page.locator('[data-cmd="1"]').isDisabled(), true);
        if (game === 'keep-the-lights-on') {
          const beaconLoad = page.locator('[data-load=beacon]');
          const before = await beaconLoad.getAttribute('aria-pressed');
          assert.equal(await beaconLoad.isDisabled(), true);
          await pause.press('1');
          assert.equal(await beaconLoad.getAttribute('aria-pressed'), before);
        }
        await pause.click();
        assert.equal(await pause.textContent(), 'Resume', game);
        await pause.click();
        assert.equal(await pause.textContent(), 'Pause', game);
      }

      if (game === 'pick-the-orbit') {
        await page.locator('[data-help]').click();
        assert.equal(await page.locator('[data-launch]').isDisabled(), true);
        assert.equal(await page.locator('[data-alt-up]').isDisabled(), true);
        await page.locator('[data-act=close-help]').click();
        assert.equal(await page.locator('[data-launch]').isEnabled(), true);
      }

      await page.locator('[data-mode=live]').press('Enter');
      await page.locator('[data-class-panel]').waitFor();
      await page.getByText(/Test relay offline/).waitFor();
      await page.locator('[data-mode=missions]').press('Enter');
      await page.locator('[data-class-panel]').waitFor({ state: 'hidden' });
      await page.close();
    }

    const beacon = await browser.newPage();
    beacon.setDefaultTimeout(5_000);
    await beacon.addInitScript(() => localStorage.setItem('read-the-beacon:best', '{"first-lock":3}'));
    await beacon.goto(origin + '/games/read-the-beacon/');
    await beacon.locator('[data-act=start]').click();
    await beacon.locator('[data-level]').nth(1).click();
    assert.equal(await beacon.locator('[data-frame]').textContent(), '0/10');
    await beacon.locator('[data-act=start]').click();
    assert.equal(await beacon.locator('[data-frame]').textContent(), '0/10');
    await beacon.close();

    const recovery = await browser.newPage();
    recovery.setDefaultTimeout(5_000);
    await recovery.goto(origin + '/games/recovery-clock/');
    await recovery.locator('[data-act=start]').click();
    const deploy = recovery.locator('[data-deploy]');
    await recovery.locator('[data-deploy]:enabled').waitFor({ timeout: 18_000 });
    await recovery.locator('[data-pause]').click();
    assert.equal(await deploy.isDisabled(), true);
    assert.equal(await deploy.textContent(), 'Open chute!');
    await recovery.locator('[data-pause]').click();
    await deploy.click();
    assert.equal(await deploy.textContent(), 'Chute open');
    await recovery.close();

    const balloon = await browser.newPage();
    balloon.setDefaultTimeout(5_000);
    await balloon.goto(origin + '/games/balloon-watch/');
    await balloon.locator('[data-open]').click();
    await balloon.evaluate(() => {
      File.prototype.text = () => new Promise(resolve => {
        window.finishReading = () => resolve('pressure_pa,status\n92000,ok');
      });
    });
    await balloon.locator('[data-csv]').setInputFiles({
      name: 'station.csv', mimeType: 'text/csv', buffer: Buffer.from('pressure_pa,status\n92000,ok'),
    });
    await balloon.waitForFunction(() => typeof window.finishReading === 'function');
    const reading = balloon.locator('[data-report] input[type=number]');
    await reading.fill('975');
    await balloon.evaluate(async () => { window.finishReading(); await Promise.resolve(); });
    assert.equal(await reading.inputValue(), '975');
    await balloon.close();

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
      const clock = rockoon.locator('[data-turn-clock]');
      await clock.waitFor();
      await rockoon.locator('[data-help]').click();
      const timeBeforeHelp = Number.parseInt(await clock.textContent(), 10);
      await rockoon.waitForTimeout(2_200);
      const timeInHelp = Number.parseInt(await clock.textContent(), 10);
      assert.ok(timeInHelp >= timeBeforeHelp - 1, 'Help preserves the local turn time');
      await rockoon.locator('[data-act=howto]').press('Escape');
      await rockoon.locator('[data-act=howto]').waitFor({ state: 'hidden' });
      const pause = rockoon.locator('[data-pause]');
      await pause.click();
      assert.equal(await pause.getAttribute('aria-label'), 'Resume');
      await pause.click();
      assert.equal(await pause.getAttribute('aria-label'), 'Pause');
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
