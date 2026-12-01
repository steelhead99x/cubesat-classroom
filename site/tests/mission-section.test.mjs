import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { serveDist, findChrome } from './mobile/serve.mjs';

const chrome = findChrome();
const built = existsSync(new URL('../dist/missions/index.html', import.meta.url));

async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((input, position) => {
    input.value = String(position);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

const challenges = [
  {
    id: 'catch-a-whisper',
    async play(page, press) {
      for (const offset of [10, 10, 10, 9, 7.5, 3.5, -3.5, -7.5, -9, -10, -10, -10]) {
        await setRange(page, '[data-dial]', offset);
        await press('[data-read]');
      }
      assert.match(await page.locator('[data-report]').textContent(), /Mission complete/);
    },
  },
  {
    id: 'survive-eclipse',
    async play(page, press) {
      const switches = [null, 'camera', 'camera', null, null, 'camera', 'camera', 'radio'];
      for (const control of switches) {
        if (control) await press('button[data-' + control + ']');
        await press('[data-advance]');
      }
    },
  },
  {
    id: 'bring-back-a-picture',
    async play(page, press) {
      await press('[data-plan]');
      await setRange(page, '[data-time-slider]', 16);
      await press('[data-expose]');
      await press('[data-strip="0"]');
      await press('[data-strip="2"]');
      await press('[data-downlink]');
    },
  },
];

test('all three missions can be completed on desktop and phone and persist on the hub', {
  skip: !built || !chrome ? 'needs npm run build and Chrome' : false,
}, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280]) {
      const phone = width === 390;
      const context = await browser.newContext({
        viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
      });
      await context.route('**/*', route =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const press = selector => phone ? page.locator(selector).tap() : page.locator(selector).press('Enter');
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/missions/');
      await page.locator('[data-progress-total]').waitFor();
      assert.equal(await page.locator('[data-progress-total]').textContent(), '0 of 3 completed');
      assert.equal(await page.locator('.mission-card').count(), 3);
      for (const challenge of challenges) {
        const link = page.locator('main .mission-card a[href="/missions/' + challenge.id + '/"]');
        if (phone) await link.tap();
        else await link.press('Enter');
        await page.waitForURL(origin + '/missions/' + challenge.id + '/');
        await page.locator('[data-mission-run="' + challenge.id + '"]').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
          challenge.id + ' overflows at ' + width + 'px');
        await page.waitForLoadState('load');
        await challenge.play(page, press);
        await page.waitForFunction(id => localStorage.getItem('cubesat-mission-complete:' + id) === 'yes', challenge.id);
        const response = await page.goto(origin + '/missions/');
        assert.equal(response.status(), 200);
      }
      assert.equal(await page.locator('[data-progress-total]').textContent(), '3 of 3 completed');
      assert.equal(await page.locator('[data-mission-progress][data-completed]').count(), 3);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await close();
  }
});
