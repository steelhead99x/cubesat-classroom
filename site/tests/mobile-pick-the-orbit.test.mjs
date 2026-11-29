// Pick the Orbit on a phone: nothing over the globe, no cut-off text, one screen in portrait,
// readable text, 44 px taps, and a reason next to every disabled control. Uses the built site:
//   npm run build && node --test tests/mobile-pick-the-orbit.test.mjs
// Skips when dist/ or Chrome is missing, so `npm test` still runs on a fresh checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serveDist, findChrome } from './mobile/serve.mjs';

const page = '/games/pick-the-orbit/';
const built = existsSync(fileURLToPath(new URL(`../dist${page}index.html`, import.meta.url)));
const chrome = findChrome();
const check = readFileSync(new URL('./mobile/fit-check.js', import.meta.url), 'utf8');
// Galaxy A16 and Pixel 9 Pro Chrome viewports (measured on the phones over Chrome remote debugging), an iPhone SE, a Pixel 7 and a portrait iPad.
const phones = [['galaxy-a16', 384, 692], ['pixel-9-pro', 426, 804], ['iphone-se', 375, 667], ['pixel-7', 412, 915], ['ipad', 768, 1024]];

test('Pick the Orbit fits a phone screen with nothing over the globe', { skip: !built || !chrome ? 'needs npm run build and Chrome' : false }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    for (const [label, width, height] of phones) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await context.addInitScript(() => { window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
      const tab = await context.newPage();
      await tab.goto(origin + page, { waitUntil: 'load' });
      await tab.waitForTimeout(800);
      const r = await tab.evaluate(`(${check})('.play-shell')`);
      const at = `${label} ${width}x${height}`;
      assert.ok(r.overflowX <= 1, `${at}: page scrolls sideways by ${r.overflowX}px`);
      assert.deepEqual(r.covered, [], `${at}: something covers the globe`);
      assert.deepEqual(r.truncated, [], `${at}: text is cut off`);
      assert.deepEqual(r.innerScroll, [], `${at}: part of the game scrolls inside itself`);
      assert.deepEqual(r.noReason, [], `${at}: a disabled control gives no reason`);
      assert.deepEqual(r.small, [], `${at}: tap targets under 44px`);
      assert.deepEqual(r.tiny, [], `${at}: text under 12px`);
      assert.ok(r.fits, `${at}: the game ends at ${r.rootBottom}px, below the ${height}px screen`);
      assert.ok(r.stageHeight >= 110, `${at}: the globe is only ${r.stageHeight}px tall`);
      assert.ok(r.cls < 0.1, `${at}: layout shift ${r.cls}`);
      // Launch works from the first screen, with no card to dismiss first.
      assert.equal(await tab.locator('[data-launch]').isEnabled(), true, `${at}: Launch should be ready`);
      await tab.locator('[data-inc-up]').click();
      assert.match(await tab.locator('[data-now]').textContent(), /\S/, `${at}: guidance line is empty`);
      await context.close();
    }
  } finally {
    await browser.close();
    await close();
  }
});
