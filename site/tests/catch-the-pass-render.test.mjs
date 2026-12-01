import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { findChrome, serveDist } from './mobile/serve.mjs';

const path = '/games/catch-the-pass/';
const built = existsSync(new URL('../dist' + path + 'index.html', import.meta.url));
const chrome = findChrome();

test('Catch the Pass paints a full high-density stage, reuses the sky, and idles when paused', {
  skip: !built || !chrome ? 'needs npm run build and Chrome' : false,
}, async () => {
  const { chromium } = await import('playwright-core');
  const server = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      deviceScaleFactor: 3, reducedMotion: 'reduce',
    });
    await page.addInitScript(() => {
      window.skyPaints = 0;
      window.skyBackdrop = null;
      window.skyBackgrounds = new WeakMap();
      const context = CanvasRenderingContext2D.prototype;
      const drawImage = context.drawImage;
      const createLinearGradient = context.createLinearGradient;
      context.createLinearGradient = function (...args) {
        window.skyBackgrounds.set(this.canvas, (window.skyBackgrounds.get(this.canvas) ?? 0) + 1);
        return createLinearGradient.apply(this, args);
      };
      context.drawImage = function (source, ...args) {
        if (this.canvas.matches('[data-ctp] .stage canvas')) {
          window.skyPaints++;
          window.skyBackdrop = source;
        }
        return drawImage.call(this, source, ...args);
      };
    });
    await page.goto(server.origin + path);
    const stage = page.locator('[data-ctp] .stage canvas');
    await stage.scrollIntoViewIfNeeded();
    const fontsLoadedAt = await page.evaluate(async () => {
      await document.fonts.ready;
      return window.skyPaints;
    });
    await page.waitForFunction(previous => window.skyPaints >= previous + 3, fontsLoadedAt);
    const first = await stage.evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      return {
        density: canvas.width / canvas.clientWidth,
        bottomRight: ctx.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3],
        backgrounds: window.skyBackgrounds.get(window.skyBackdrop),
      };
    });
    assert.equal(first.density, 2, 'use at most two backing pixels per CSS pixel');
    assert.equal(first.bottomRight, 255, 'the sky paints the entire backing store');
    assert.ok(first.backgrounds >= 1, 'paint the backdrop once before composition');
    const before = await page.evaluate(() => window.skyPaints);
    await page.waitForFunction(previous => window.skyPaints >= previous + 4, before);
    assert.equal(await page.evaluate(() => window.skyBackgrounds.get(window.skyBackdrop)),
      first.backgrounds, 'repaint moving objects without rebuilding the static backdrop');

    await page.locator('[data-pause]').tap();
    await page.locator('[data-resume]').waitFor();
    // Let in-flight visual effects and any intersection updates finish.
    const idle = await page.evaluate(async () => {
      await new Promise(resolve => setTimeout(resolve, 450));
      const before = window.skyPaints;
      for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
      return window.skyPaints - before;
    });
    assert.equal(idle, 0, 'a paused stage does not paint on every animation frame');

    await page.setViewportSize({ width: 430, height: 844 });
    await page.waitForFunction(previous => window.skyBackgrounds.get(window.skyBackdrop) > previous, first.backgrounds);
    assert.equal(await stage.evaluate(canvas => canvas.width / canvas.clientWidth), 2);
  } finally {
    await browser.close();
    await server.close();
  }
});
