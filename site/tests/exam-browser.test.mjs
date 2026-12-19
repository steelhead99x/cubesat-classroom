import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const built = existsSync(new URL('../dist/exam-prep/index.html', import.meta.url));
const skip = !built || !chrome ? 'needs npm run build and Chrome' : false;

test('exam levels keep independent answers and blocked storage still allows practice', { skip }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  const exam = level => `${origin}/exam-prep/${level}/exam/`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome });
    const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const start = page.locator('[data-start]');
    const answer = page.locator('[data-run] input').first();
    // Hold the lazy question pool until the initial button state is checked.
    let resumePool;
    const poolReady = new Promise(resolve => { resumePool = resolve; });
    await page.route('**/technician.*.js', async route => {
      await poolReady;
      await route.continue();
    });
    await page.goto(exam('technician'), { waitUntil: 'domcontentloaded' });
    try {
      assert.equal(await start.isDisabled(), true);
    } finally {
      resumePool();
    }
    await start.click();
    await answer.check();
    const question = await page.locator('#exam-question').innerText();
    await page.goto(exam('general'));
    await start.click();
    await answer.waitFor();
    await page.goto(exam('technician'));
    await page.locator('[data-continue]').click();
    assert.equal(await answer.isChecked(), true);
    assert.equal(await page.locator('#exam-question').innerText(), question);

    await page.goto(`${origin}/exam-prep/`);
    const upload = buffer => page.locator('[data-import]').setInputFiles({
      name: 'prep.json', mimeType: 'application/json', buffer: Buffer.from(buffer),
    });
    await upload('{"version":1}');
    await page.getByText(/not exam progress/).waitFor();
    // File reading and confirmation run asynchronously after setInputFiles.
    await Promise.all([
      page.waitForEvent('dialog').then(dialog => dialog.dismiss()),
      upload('{"version":1,"exams":[],"plan":{},"questions":{}}'),
    ]);
    await page.goto(exam('technician'));
    await page.locator('[data-continue]').click();
    assert.equal(await answer.isChecked(), true);

    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
    }));
    await page.goto(exam('extra'));
    await start.click();
    await answer.check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.locator('[data-run]').getByRole('button', { name: 'Back' }).click();
    assert.equal(await answer.isChecked(), true);
    assert.match(await page.locator('[data-save-note]').innerText(), /only while this page is open/);
    await page.goto(exam('technician'));
    await start.click();
    await page.locator('#exam-question').waitFor();
    for (let i = 0; i < 35; i++) await page.keyboard.press('n');
    await page.locator('[data-confirm-go]').click();
    await page.getByText(/Review the questions below/).waitFor();
    assert.equal(await page.locator('.missed-list article').count(), 35);
    assert.equal(await page.locator('a[href*="misses=last"]').count(), 0);
    await page.goto(`${origin}/exam-prep/general/study/`);
    await page.locator('[data-card] .choice').first().click();
    assert.match(await page.locator('[data-counts]').innerText(), /only while this page is open/);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await close();
  }
});

test('an older tab cannot overwrite answers, resubmit a finished test or discard a newer draft', { skip }, async () => {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome });
    const context = await browser.newContext();
    const [a, b] = await Promise.all([context.newPage(), context.newPage()]);
    const url = `${origin}/exam-prep/technician/exam/`;
    const saved = () => a.evaluate(() => JSON.parse(localStorage.getItem('cubesat.exam-prep')));
    await a.goto(url);
    await a.locator('[data-start]').click();
    await a.locator('#exam-question').waitFor();
    await b.goto(url);
    await b.locator('[data-continue]').click();
    await a.locator('[data-run] input').first().check();
    await b.getByRole('button', { name: 'Next', exact: true }).click();
    assert.equal(Object.keys((await saved()).drafts.technician.answers).length, 1);
    assert.match(await b.locator('[data-save-note]').innerText(), /changed in another tab/);
    await b.locator('[data-start]').click();
    await b.locator('[data-restart-yes]').waitFor();
    await a.keyboard.press('n');
    await b.locator('[data-restart-yes]').click();
    assert.equal((await saved()).drafts.technician.cursor, 1);
    // Both tabs reach the submit warning on the same saved question.
    for (let i = 0; i < 34; i++) await a.keyboard.press('n');
    await a.locator('[data-confirm]').waitFor();
    await b.locator('[data-continue]').click();
    await b.keyboard.press('n');
    await b.locator('[data-confirm]').waitFor();
    await a.locator('[data-run] input').first().check();
    assert.equal(await a.locator('[data-confirm-go]').count(), 0);
    await a.keyboard.press('n');
    assert.match(await a.locator('[data-confirm]').innerText(), /^33 unanswered/);
    await a.locator('[data-confirm-go]').click();
    await b.locator('[data-confirm-go]').click();
    const result = await saved();
    assert.equal(result.exams.length, 1);
    assert.equal(result.drafts.technician, undefined);
    assert.ok(Math.abs(Date.now() - result.exams[0].at) < 10_000);
  } finally {
    await browser?.close();
    await close();
  }
});
