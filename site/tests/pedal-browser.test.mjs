import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const built = existsSync(new URL('../dist/index.html', import.meta.url));
const skip = !built || !chrome ? 'needs npm run build and Chrome' : false;

async function withTrainer(viewport, section, run) {
  const { chromium } = await import('playwright-core');
  const { origin, close } = await serveDist();
  try {
    const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
    try {
      const isMobile = viewport.width < 500;
      const page = await browser.newPage({ viewport, isMobile, hasTouch: isMobile, reducedMotion: 'reduce' });
      page.setDefaultTimeout(30_000);
      await page.clock.install();
      await page.goto(`${origin}/#${section}`, { waitUntil: 'domcontentloaded' });
      const trainer = page.locator('#pedal-lab');
      await page.locator(`#${section}`).waitFor();
      await trainer.locator('[data-chain] button').first().waitFor();
      await run(page, trainer);
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
}

test('the pedal pass puts live feedback and tuning together on a phone', { skip }, async () => {
  await withTrainer({ width: 375, height: 667 }, 'pedal-pass', async (page, trainer) => {
    const start = trainer.locator('[data-pass-start]');
    const pause = trainer.locator('[data-pass-pause]');
    const step = trainer.locator('[data-step]');
    const tune = trainer.getByRole('button', { name: 'Tune up', exact: true });
    const lower = trainer.getByRole('button', { name: 'Tune down', exact: true });
    const engage = trainer.locator('[data-engage]');
    const display = trainer.locator('[data-display]');
    const readout = trainer.locator('[data-pass-readout]');
    const chart = trainer.locator('[data-pass-chart]');
    const result = trainer.locator('[data-pass-result]');

    await lower.tap();
    assert.match(await display.innerText(), /145\.790 MHz/);
    await start.tap();
    assert.equal(await trainer.locator('[data-check]').isDisabled(), true);
    const bounds = await Promise.all([start, pause, step, tune, engage, readout].map(control => control.boundingBox()));
    assert.ok(bounds.every(box => box), 'all live controls and the readout are visible');
    const top = Math.min(...bounds.map(box => box.y));
    const bottom = Math.max(...bounds.map(box => box.y + box.height));
    assert.ok(bottom - top <= 667, `live controls and readout span ${Math.round(bottom - top)} px on a 667 px screen`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

    await step.tap();
    assert.match(await step.innerText(), /1 kHz/);
    for (let i = 0; i < 3; i++) await tune.tap();
    assert.match(await display.innerText(), /145\.803 MHz/);
    // The satellite has risen far enough to decode at this setting, but the output is muted.
    await page.clock.runFor(8_000);
    assert.match(await readout.innerText(), /muted/i);
    assert.doesNotMatch(await readout.innerText(), /beacon decoded/i);

    await engage.tap();
    assert.equal(await engage.getAttribute('aria-pressed'), 'true');
    assert.match(await readout.innerText(), /beacon decoded/i);
    await trainer.locator('[data-band]').selectOption('70');
    assert.match(await readout.innerText(), /2 m/i);
    assert.doesNotMatch(await readout.innerText(), /\d{4,}(?:\.\d+)? kHz/i);
    await trainer.locator('[data-band]').selectOption('2');

    await pause.tap();
    const held = await readout.innerText();
    await page.clock.runFor(2_000);
    assert.equal(await readout.innerText(), held, 'pausing freezes the pass');
    assert.equal(await trainer.locator('[data-check]').isDisabled(), true);
    await pause.tap();
    await page.clock.runFor(40_000);
    assert.match(await result.innerText(), /\d+%/);
    assert.equal(await chart.isVisible(), true);
    assert.match(await trainer.locator('[data-pass-tip]').innerText(), /\S/);
    assert.match(await trainer.locator('#pedal-task').innerText(), /1 of 3/, 'a pass does not complete bench steps');
    assert.match(await display.innerText(), /145\.790 MHz.*muted/i, 'the pass restores the bench tuning and ENGAGE');

    await trainer.locator('[data-reset]').tap();
    assert.equal(await chart.isVisible(), false);
    assert.equal(await result.innerText(), '');
    assert.equal(await trainer.locator('[data-pass-tip]').innerText(), '');
    assert.equal(await engage.getAttribute('aria-pressed'), 'false');
  });
});

test('the pedal bench can be completed and restarted with keyboard controls', { skip }, async () => {
  await withTrainer({ width: 1280, height: 900 }, 'pedal-lab', async (_page, trainer) => {
    const engage = trainer.locator('[data-engage]');
    const tune = trainer.getByRole('button', { name: 'Tune up', exact: true });
    const gain = trainer.locator('[data-gain]');
    const check = trainer.locator('[data-check]');
    const task = trainer.locator('#pedal-task');
    const display = trainer.locator('[data-display]');

    await engage.press('Enter');
    assert.match(await task.innerText(), /2 of 3/);
    assert.match(await trainer.locator("[data-setup-help]").innerText(), /Tap \+ to tune higher/);
    const feedback = trainer.locator('[data-feedback]');
    await check.press('Enter');
    assert.match(await feedback.innerText(), /Tap \+ to tune higher/);
    await tune.press('Enter');
    assert.equal(await feedback.innerText(), '');
    await check.press('Enter');
    assert.match(await task.innerText(), /3 of 3.*Raise GAIN/);
    await gain.press('End');
    assert.match(await display.innerText(), /clipping/i);
    assert.match(await task.innerText(), /Lower GAIN.*Check setting/);
    await check.press('Enter');
    assert.match(await feedback.innerText(), /Lower GAIN/);
    await gain.press('Home');
    for (let i = 0; i < 17; i++) await gain.press('ArrowRight');
    assert.equal(await feedback.innerText(), '');
    await check.press('Enter');
    assert.match(await task.innerText(), /complete/i);

    for (let i = 0; i < 7; i++) await gain.press('ArrowLeft');
    assert.equal(await gain.inputValue(), '10');
    const gainPrediction = trainer.locator('[data-exp="six-db"]');
    const doubles = gainPrediction.getByRole('radio', { name: 'It about doubles' });
    await doubles.press('Space');
    for (let i = 0; i < 6; i++) await gain.press('ArrowRight');
    assert.equal(await doubles.isDisabled(), true, 'a prediction made at 10 dB keeps its baseline');

    const prediction = trainer.locator('[data-exp="band"]');
    const choice = prediction.getByRole('radio', { name: 'The signal gets stronger' });
    await choice.press('Space');
    await trainer.locator('[data-band]').press('End');
    assert.equal(await choice.isDisabled(), true);
    assert.match(await prediction.locator('[data-exp-result]').innerText(), /satellite disappears/i);

    await trainer.locator('[data-reset]').press('Enter');
    assert.match(await task.innerText(), /1 of 3/);
    assert.match(await display.innerText(), /145\.795 MHz.*muted/i);
    assert.equal(await engage.getAttribute('aria-pressed'), 'false');
    assert.equal(await gain.inputValue(), '0');
    assert.equal(await choice.isEnabled(), true);
    assert.equal(await choice.isChecked(), false);
    assert.equal(await prediction.locator('[data-exp-result]').innerText(), '');
  });
});

test('the pedal tune knob preserves zoom and only its released pointer changes the step', { skip }, async () => {
  await withTrainer({ width: 1280, height: 900 }, 'pedal-lab', async (page, trainer) => {
    await trainer.locator('[data-pass-start]').click();
    await trainer.locator('[data-pass-pause]').click();
    const knob = trainer.locator('[data-knob="tune"]');
    const step = trainer.locator('[data-step]');
    const display = trainer.locator('[data-display]');
    const initial = await display.innerText();

    const zoomAllowed = await knob.evaluate(target => target.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -10, ctrlKey: true, bubbles: true, cancelable: true }),
    ));
    assert.equal(zoomAllowed, true);
    assert.equal(await display.innerText(), initial);
    await knob.dispatchEvent('wheel', { deltaY: -10, bubbles: true, cancelable: true });
    assert.match(await display.innerText(), /145\.805 MHz/);

    await knob.hover();
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    assert.match(await step.innerText(), /5 kHz/);
    await page.mouse.down();
    await knob.dispatchEvent('pointerup', { pointerId: 99, pointerType: 'touch' });
    assert.match(await step.innerText(), /5 kHz/);
    await page.mouse.up();
    assert.match(await step.innerText(), /1 kHz/);
  });
});

test('a pass at zero LEVEL explains the silence even at peak signal', { skip }, async () => {
  await withTrainer({ width: 375, height: 667 }, 'pedal-pass', async (page, trainer) => {
    await trainer.locator('[data-volume]').press('Home');
    await trainer.locator('[data-pass-start]').tap();
    await trainer.locator('[data-engage]').tap();
    await page.clock.runFor(18_000);
    assert.match(await trainer.locator('[data-pass-readout]').innerText(), /silent at LEVEL 0%/);
    assert.match(await trainer.locator('[data-pass-guide]').innerText(), /Raise LEVEL/);
    await page.clock.runFor(25_000);
    assert.match(await trainer.locator('[data-pass-result]').innerText(), /Heard: 0%. Decoded: 0%/);
    assert.match(await trainer.locator('[data-pass-tip]').innerText(), /LEVEL was at zero/);
  });
});

test('the bench cannot confirm a silent output and recovers when LEVEL rises', { skip }, async () => {
  await withTrainer({ width: 375, height: 667 }, 'pedal-lab', async (_, trainer) => {
    const volume = trainer.locator('[data-volume]');
    const task = trainer.locator('#pedal-task');
    await volume.press('Home');
    await trainer.locator('[data-engage]').tap();
    assert.match(await task.innerText(), /1 of 3/);
    assert.match(await trainer.locator('[data-feedback]').innerText(), /LEVEL/);
    await volume.press('ArrowRight');
    await trainer.locator('[data-check]').tap();
    assert.match(await task.innerText(), /2 of 3/);
    await trainer.getByRole('button', { name: 'Tune up', exact: true }).tap();
    await volume.press('Home');
    await trainer.locator('[data-check]').tap();
    assert.match(await task.innerText(), /2 of 3/);
    assert.match(await trainer.locator('[data-feedback]').innerText(), /LEVEL/);
  });
});

test('bench confirmation follows the current settings and the pass guide flags unreachable steps', { skip }, async () => {
  await withTrainer({ width: 375, height: 667 }, 'pedal-pass', async (page, trainer) => {
    const control = name => trainer.locator(`[data-${name}]`);
    await control('engage').tap();
    await control('up').tap();
    await control('check').tap();
    assert.match(await control('feedback').innerText(), /confirmed/);
    await control('band').selectOption('70');
    assert.equal(await control('feedback').textContent(), '');
    await control('band').selectOption('2');
    await control('pass-start').tap();
    await page.clock.runFor(4600);
    await control('pass-pause').tap();
    assert.match(await control('pass-guide').innerText(), /1 kHz/);
    await control('step').tap();
    assert.match(await control('pass-guide').innerText(), /up/);
    for (let i = 0; i < 3; i++) await control('up').tap();
    assert.match(await control('pass-guide').innerText(), /found it/);
  });
});
