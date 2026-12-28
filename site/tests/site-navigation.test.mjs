import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const skip = !chrome || !existsSync(new URL('../dist/exam-prep/index.html', import.meta.url))
  ? 'needs Chrome and a built site' : false;

async function examPage(t, width, height) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: chrome });
  t.after(() => browser.close());
  const { origin, close } = await serveDist();
  t.after(close);
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(origin + '/exam-prep/');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('the whole menu fits on narrow screens', { skip }, async t => {
  const page = await examPage(t, 320, 568);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  assert.equal(await nav.locator('[aria-current="page"]').innerText(), 'Exam prep');
  const last = nav.getByRole('link').last();
  assert.ok(await last.evaluate(link => link.getBoundingClientRect().bottom <= innerHeight),
    'last section is reachable without scrolling past a full phone screen');
  assert.ok(await nav.getByRole('link').evaluateAll(links => links.every(a =>
    a.clientHeight >= 44 && a.getBoundingClientRect().right <= innerWidth)));
});

test('Tab can leave the open menu while Escape returns to the trigger', { skip }, async t => {
  const page = await examPage(t, 360, 650);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  await nav.getByRole('link').last().focus();
  await page.keyboard.press('Tab');
  assert.equal(await nav.isVisible(), false);
  assert.ok(await page.locator('main :focus').count());
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click();
  await page.keyboard.press('Escape');
  assert.ok(await menu.evaluate(button => button === document.activeElement));
});

test('the keyboard stays on a visible menu control when rotating the screen', { skip }, async t => {
  const page = await examPage(t, 1024, 600);
  const more = page.getByRole('button', { name: 'More', exact: true });
  await more.press('ArrowDown');
  assert.equal(await more.getAttribute('aria-expanded'), 'true');
  await page.setViewportSize({ width: 390, height: 700 });
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await page.locator('[data-menu-toggle]:focus').waitFor();
  assert.ok(await menu.evaluate(button => button === document.activeElement));
  await menu.click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-menu-toggle]').getAttribute('aria-expanded'), 'false');
  await page.setViewportSize({ width: 1024, height: 600 });
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
});

test('footer lesson links have distinct names and groups share space on small phones', { skip }, async t => {
  const page = await examPage(t, 320, 568);
  const footer = page.getByRole('navigation', { name: 'Footer', exact: true });
  const labels = await footer.getByRole('link').allInnerTexts();
  assert.equal(labels.length, new Set(labels).size);
  assert.ok(await footer.getByRole('heading').evaluateAll(headings =>
    new Set(headings.map(h => h.getBoundingClientRect().left)).size === 2));
});

test('printing a study sheet leaves out the site menus and keeps the example', { skip }, async t => {
  const page = await examPage(t, 850, 1100);
  await page.goto(new URL('formulas/', page.url()).href);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.site-header').isVisible(), false);
  assert.equal(await page.locator('.site-footer').isVisible(), false);
  assert.equal(await page.locator('.exam-nav').isVisible(), false);
  assert.equal(await page.locator('#ohms').isVisible(), true);
});

test('a glossary search with no results can be cleared without leaving the page', { skip }, async t => {
  const page = await examPage(t, 320, 620);
  await page.goto(new URL('/wiki/?q=zzzzmiss', page.url()).href);
  await page.locator('#wiki-empty').waitFor();
  const clear = page.getByRole('button', { name: 'Clear search' });
  assert.ok(await clear.isVisible());
  await clear.click();
  assert.ok(await page.locator('#wiki-filter').evaluate(el => !el.value && document.activeElement === el));
  assert.equal(await page.locator('[data-entry][hidden]').count(), 0);
  assert.equal(new URL(page.url()).searchParams.has('q'), false);
});
