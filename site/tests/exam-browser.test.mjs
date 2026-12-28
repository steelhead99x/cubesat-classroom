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
    await b.locator('[data-run]').waitFor({ state: 'hidden', timeout: 4000 });
    assert.equal(Object.keys((await saved()).drafts.technician.answers).length, 1);
    assert.match(await b.locator('[data-save-note]').innerText(), /changed in another tab/);
    await b.locator('[data-start]').click();
    await b.locator('[data-restart-yes]').waitFor();
    await a.keyboard.press('n');
    await b.locator('[data-restart-yes]').waitFor({ state: 'hidden', timeout: 4000 });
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
    await b.locator('[data-confirm-go]').waitFor({ state: 'hidden', timeout: 4000 });
    const result = await saved();
    assert.equal(result.exams.length, 1);
    assert.equal(result.drafts.technician, undefined);
    assert.ok(Math.abs(Date.now() - result.exams[0].at) < 10_000);
  } finally {
    await browser?.close();
    await close();
  }
});

async function practicePage(t) {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  let browser;
  t.after(async () => {
    await browser?.close();
    await close();
  });
  browser = await chromium.launch({ executablePath: chrome });
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 320, height: 720 } });
  page.setDefaultTimeout(10_000);
  return page;
}

test('review jumps to skipped questions and only a deliberate submit records the exam', { skip }, async t => {
  const page = await practicePage(t);
  await page.goto('/exam-prep/technician/exam/');
  await page.locator('[data-start]').click();
  const results = page.locator('[data-result]');
  const question = page.locator('#exam-question');
  await question.waitFor();
  const firstPrompt = await question.innerText();
  // Leave only the first question blank.
  await page.keyboard.press('n');
  for (let i = 1; i < 35; i++) {
    await page.keyboard.press('1');
    await page.keyboard.press('n');
  }
  await page.locator('[data-confirm]').waitFor();
  await page.keyboard.press('n');
  assert.equal(await results.isVisible(), false, 'Next must never submit an exam');
  const jump = page.locator('[data-review] select');
  assert.equal(await jump.inputValue(), '0');
  await page.getByRole('button', { name: 'Go to question' }).click();
  assert.equal(await question.innerText(), firstPrompt);
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'Review answers' }).click();
  assert.match(await page.locator('[data-confirm]').innerText(), /35 answered/);
  assert.match(await jump.locator('option').first().innerText(), /B/);
  await jump.selectOption('34');
  await page.getByRole('button', { name: 'Go to question' }).click();
  await page.keyboard.press('n');
  assert.equal(await results.isVisible(), false, 'Even a full set of answers needs confirmation');
  await page.getByRole('button', { name: 'Submit exam' }).click();
  await results.waitFor();
  await page.getByRole('button', { name: 'Start another' }).click();
  assert.equal(await page.locator('[data-start]').evaluate(el => document.activeElement === el), true);
});

test('a missed flashcard can be cleared and a finished or empty filter has a way back', { skip }, async t => {
  const page = await practicePage(t);
  await page.goto('/exam-prep/technician/study/?misses=all');
  const showAll = page.getByRole('button', { name: 'Study all cards' });
  await page.getByText(/No missed cards/).first().waitFor();
  assert.equal(await showAll.isVisible(), true);
  await showAll.click();
  const choices = page.locator('[data-card] .choice');
  await choices.first().waitFor();
  assert.equal(new URL(page.url()).searchParams.has('misses'), false);
  await page.locator('header a:visible').first().focus();
  await page.keyboard.press('1');
  assert.equal(await choices.first().isDisabled(), false, 'navigation must not answer a card');
  await page.evaluate(() => localStorage.setItem('cubesat.exam-prep', JSON.stringify({
    exams: [{ level: 'technician', total: 35, correct: 22 }], plan: {},
    version: 1, questions: { T1A01: { seen: 1, correct: 0, wrong: 1, last: 'wrong' } },
  })));
  await page.locator('[data-mode]').selectOption('last');
  assert.match(await page.locator('[data-counts]').innerText(), /no list of missed questions/i,
    'A partial record cannot prove a perfect score');
  await page.locator('[data-mode]').selectOption('all');
  assert.equal(new URL(page.url()).searchParams.get('misses'), 'all');
  await page.locator('[data-sub]').selectOption('T2');
  assert.equal(await showAll.isVisible(), true, 'the topic filter must preserve missed-card mode');
  await page.locator('[data-sub]').selectOption('T1');
  assert.match(await page.locator('[data-card] .q-meta').innerText(), /T1A01/);
  // Use the actual pool key, even if the question is revised.
  const { default: pool } = await import('../src/exam/pools/technician.json', { with: { type: 'json' } });
  const answer = pool.subelements[0].groups[0].questions.find(q => q.id === 'T1A01').answer;
  await choices.nth((answer + 1) % 4).click();
  assert.match(await page.locator('#study-feedback').innerText(), /again/);
  await page.keyboard.press('n');
  assert.match(await page.locator('[data-card] .q-meta').innerText(), /2 of 2/);
  await choices.nth(answer).click();
  assert.doesNotMatch(await page.locator('[data-counts]').innerText(), /Nothing in this filter/);
  await page.getByRole('button', { name: 'Finish' }).click();
  assert.equal(await showAll.isVisible(), true);
  await showAll.click();
  assert.equal(await page.locator('#study-question').evaluate(el => document.activeElement === el), true);
});

test('a failed pool request ends the loading state and offers a working retry', { skip }, async t => {
  const page = await practicePage(t);
  for (const mode of ['exam', 'study']) {
    await page.route('**/technician.*.js', route => route.abort(), { times: 1 });
    await page.goto('/exam-prep/technician/' + mode + '/');
    const tool = page.locator('.tool');
    await tool.getByText(/did not load/).waitFor();
    assert.equal(await tool.getByRole('alert').count(), 1);
    assert.doesNotMatch(await tool.innerText(), /Loading/);
    await tool.getByRole('button', { name: 'Try again' }).click();
    await page.locator(mode === 'exam' ? '[data-start]:enabled' : '#study-question').waitFor();
  }
});
