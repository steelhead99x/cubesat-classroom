import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const skip = !chrome || !existsSync(new URL('../dist/index.html', import.meta.url))
  ? 'needs Chrome and a built site' : false;

test('phone simulator timestamps, contact, lesson search and per-level progress', { skip }, async t => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  t.after(close);
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 650 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const by = selector => page.locator(selector);
  await page.goto(origin + '/#demo');
  await by('[data-action="sensors"]').click();
  await page.waitForFunction(() => document.querySelector('[data-temp]').textContent.includes('°C'));
  const sample = JSON.parse(await by('[data-raw]').textContent()).sample;
  assert.equal(sample.source, 'simulation');
  assert.ok(await page.evaluate(() => Date.now()) - sample.captured_unix_ms >= 150, 'capture precedes the return leg');
  assert.equal(await by('.instruments dt, .instruments dd').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1)), true);
  await by('[data-contact]').click();
  assert.match(await by('[data-fresh]').textContent(), /Historical/);
  assert.equal(await by('[data-action="video"]').getAttribute('aria-disabled'), 'true');
  await by('[data-contact]').click();
  assert.match(await by('[data-fresh]').textContent(), /Historical/, 'reconnecting cannot renew a previous reading');
  await by('[data-action="sensors"]').click();
  await by('[data-fresh]').filter({ hasText: 'Fresh' }).waitFor();
  await by('[data-action="video"]').click();
  await by('[data-burst-status]').filter({ hasText: /of 8 pictures/ }).waitFor();
  await by('[data-contact]').click();
  await by('[data-frames]').filter({ hasText: 'incomplete' }).waitFor();
  await page.goto(origin + '/quests/');
  const progress = by('[data-lesson-state="first-contact"]');
  assert.equal(await progress.innerText(), 'Patch earned');
  const input = by('#lesson-query');
  await input.fill('light');
  assert.ok(await by('a.lesson-card-link[href$="/light-and-shadow/"]').isVisible());
  assert.ok(await by('a.lesson-card-link[href$="/predict-a-rocket/"]').isHidden());
  await input.fill('Temperature, volt');
  assert.equal(await by('[data-lesson-topic]:visible').count(), 1);
  await by('[data-topic-filter="radio"]').click();
  assert.ok(await by('[data-empty]').isVisible());
  await by('[data-reset-filter]').click();
  assert.equal(await by('[data-lesson-topic]:visible').count(), await by('[data-lesson-topic]').count());
  await page.evaluate(() => localStorage.setItem('cubesat.steps.first-contact.beginner',
    JSON.stringify({ done: [], current: 0, checked: true })));
  await by('a.lesson-card-link[href$="/first-contact/"]').click();
  const runner = by('[data-run="first-contact.beginner"]');
  await runner.locator('[data-run-next]').click();
  await runner.locator('[data-run-next]').click();
  assert.equal(await runner.locator('[data-run-check]').isChecked(), false);
  await runner.locator('[data-run-check]').check();
  await page.goto(origin + '/quests/');
  assert.match(await progress.innerText(), /Complete/);
  await by('.level-picker label').filter({ hasText: 'Advanced' }).click();
  assert.equal(await progress.innerText(), 'Patch earned');
  assert.deepEqual(errors, []);
});

test('lesson steps still work with an honest save notice when storage is blocked', { skip }, async t => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  t.after(close);
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Disabled', 'SecurityError'); },
  }));
  await page.goto(origin + '/quests/first-contact/');
  const runner = page.locator('[data-run="first-contact.beginner"]');
  await runner.locator('[data-run-next]').click();
  assert.match(await runner.locator('[data-run-status]').innerText(), /1 of 2/);
  assert.match(await page.locator('[data-save-note]').innerText(), /until you leave/);
});
