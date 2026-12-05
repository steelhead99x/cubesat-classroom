import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
// Each of these pages puts its class board below the play area, outside the game's own section.
const games = ['hold-the-point', 'keep-the-lights-on', 'pick-the-orbit', 'make-the-link',
  'read-the-beacon', 'recovery-clock'];
const built = games.every(game => existsSync(new URL(`../dist/games/${game}/index.html`, import.meta.url)));

test('Play with others shows each game’s class board and Levels hides it', {
  skip: !built || !chrome ? 'needs npm run build and Chrome' : false,
}, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    for (const game of games) {
      const page = await browser.newPage();
      page.setDefaultTimeout(10_000);
      // No relay in tests: the token endpoint answers as an offline relay would.
      await page.route('**/api/games/moq-token', route => route.fulfill({
        status: 503, json: { error: 'Test relay offline.' },
      }));
      await page.goto(`${origin}/games/${game}/`);
      const panel = page.locator('[data-class-panel]');
      assert.equal(await panel.isVisible(), false, `${game}: the board starts hidden`);
      await page.locator('[data-mode=live]').click();
      await panel.waitFor({ state: 'visible' }).catch(() => assert.fail(`${game}: the class board did not appear`));
      await page.locator('[data-mode=missions]').click();
      await panel.waitFor({ state: 'hidden' });
      await page.close();
    }
  } finally {
    await browser.close();
    await close();
  }
});
