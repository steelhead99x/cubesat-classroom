// Every kind of content page on a phone: no sideways scroll, 44px taps, text 12px or larger,
// nothing cut off, every disabled control says why, and viewport-fit=cover for notched phones.
// Uses the built site:  npm run build && node --test tests/mobile-site.test.mjs
// Skips when dist/ or Chrome is missing, so `npm test` still runs on a fresh checkout.
import { examPrepPaths } from '../src/exam/paths.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serveDist, findChrome } from './mobile/serve.mjs';

const pages = [...examPrepPaths(), '/', '/games/', '/quests/', '/quests/first-contact/', '/wiki/', '/wiki/cubesat/', '/wiki/lora/', '/hardware/',
  '/volunteer/', '/plans/', '/support/', '/privacy/', '/terms/', '/open-source/', '/mission/', '/patches/', '/hub/station/', '/rockoon/workbook/'];
const built = existsSync(fileURLToPath(new URL('../dist/index.html', import.meta.url)));
const chrome = findChrome();
const check = readFileSync(new URL('./mobile/fit-check.js', import.meta.url), 'utf8');
// Galaxy A16 and Pixel 9 Pro Chrome viewports (measured on the phones) and an iPhone SE.
const phones = [['galaxy-a16', 384, 692], ['pixel-9-pro', 426, 804], ['iphone-se', 375, 667]];

test('content pages are clean on a phone', { skip: !built || !chrome ? 'needs npm run build and Chrome' : false, timeout: 600_000 }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  const problems = [];
  try {
    for (const [label, width, height] of phones) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const tab = await context.newPage();
      for (const page of pages) {
        await tab.goto(origin + page, { waitUntil: 'load' });
        if (page.endsWith('/exam/')) await tab.locator('[data-start]:enabled').waitFor();
        if (page.endsWith('/study/')) await tab.locator('[data-sub]:enabled').waitFor();
        const r = await tab.evaluate(`(${check})('body')`);
        const at = `${label} ${page}`;
        if (r.overflowX > 1) problems.push(`${at}: scrolls sideways by ${r.overflowX}px`);
        if (!r.viewportFitCover) problems.push(`${at}: no viewport-fit=cover`);
        for (const [what, list] of [['tap under 44px', r.small], ['text under 12px', r.tiny], ['cut-off text', r.truncated], ['disabled with no reason', r.noReason]])
          for (const item of list) problems.push(`${at}: ${what}: ${item}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await close();
  }
  assert.deepEqual(problems, []);
});
