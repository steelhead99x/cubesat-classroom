import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';
import { readinessNote } from '../src/exam/exam.mjs';
import catalog from '../src/exam/pools/catalog.json' with { type: 'json' };

const chrome = findChrome();
const built = existsSync(new URL('../dist/exam-prep/index.html', import.meta.url));
const skip = !built || !chrome ? 'needs npm run build and Chrome' : false;

async function openPage(t, path) {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  let browser;
  t.after(async () => { await browser?.close(); await close(); });
  browser = await chromium.launch({ executablePath: chrome });
  const context = await browser.newContext({ viewport: { width: 320, height: 720 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(origin + '/exam-prep/' + path);
  return page;
}

test('a near miss does not display the study goal as the average', () => {
  const note = readinessNote([30, 31, 31].map(correct => ({ level: 'technician', correct, total: 35 })), catalog.levels[0]);
  assert.match(note, /87\.6%/);
});

test('overview updates from a second tab and reset returns keyboard focus', { skip }, async t => {
  const page = await openPage(t, '');
  const tech = page.locator('.level-card').first();
  assert.doesNotMatch(await tech.innerText(), /No answers yet/);
  const other = await page.context().newPage();
  await other.goto(page.url() + 'technician/exam/');
  await other.locator('[data-start]').click();
  await other.locator('[data-run] input').first().check();
  await tech.getByText('1 of 35 answered', { exact: false }).waitFor();
  assert.equal(await tech.getByRole('link', { name: /Resume exam/ }).count(), 1);
  const reset = page.locator('[data-reset]');
  for (const action of ['cancel','yes']) {
    await reset.click();
    assert.ok(await page.locator('[data-reset-cancel]').evaluate(el => document.activeElement === el));
    await page.locator('[data-reset-' + action + ']').click();
    assert.ok(await reset.evaluate(el => document.activeElement === el));
  }
  assert.doesNotMatch(await tech.innerText(), /answered|Resume exam/);
});

test('pool search finds IDs and text, restores groups and shows answer letters', { skip }, async t => {
  const page = await openPage(t, 'technician/read/#T2A');
  const query = page.getByRole('searchbox');
  await query.fill(' t1a01 ');
  const results = page.locator('.read-q:visible');
  assert.equal(await results.count(), 1);
  assert.equal(await results.first().getAttribute('id'), 'T1A01');
  assert.equal(await results.locator('ol').evaluate(el => getComputedStyle(el).listStyleType), 'upper-alpha');
  assert.match(await page.locator('#T1A summary').innerText(), /1 of /);
  await query.fill('correct');
  assert.ok(await results.count() < catalog.levels[0].questionCount);
  await query.fill('satellite');
  assert.ok(await results.count() > 1);
  await query.fill('zzzzmiss');
  await page.getByText(/No questions match/).waitFor();
  await page.getByRole('button', { name: 'Clear search' }).click();
  assert.ok(await page.locator('#T2A').evaluate(el => el.open));
  assert.equal(await page.locator('.read-q:not([hidden])').count(), catalog.levels[0].questionCount);
  assert.ok(await query.evaluate(el => el === document.activeElement));
});

test('plan links track completed days after reload', { skip }, async t => {
  const page = await openPage(t, 'plan/');
  await page.locator('[data-plan-day="2"]').check();
  await page.reload();
  await page.getByText('1 of 7 days complete').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Day 2, complete' }).getAttribute('href'), '#day-2');
});

test('a figure can be enlarged without navigating away from the questions', { skip }, async t => {
  const page = await openPage(t, 'technician/read/');
  const figure = page.locator('.pool-figure').first();
  assert.equal(await figure.locator('a[target="_blank"]').count(), 1);
  assert.equal(await figure.locator('a').getAttribute('href'), await figure.locator('img').getAttribute('src'));
});
