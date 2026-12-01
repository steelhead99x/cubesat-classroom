import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { findChrome, serveDist } from './mobile/serve.mjs';

const chrome = findChrome();
const built = existsSync(new URL('../dist/games/index.html', import.meta.url));
const viewportOptions = [
  { viewport: { width: 1280, height: 900 } },
  { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

test('games and lessons catalogs filter, link to playable pages, and preserve lesson progress', {
  skip: !built || !chrome ? 'needs npm run build and Chrome' : false,
}, async () => {
  const { chromium } = await import('playwright-core');
  const server = await serveDist();
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    for (const options of viewportOptions) {
      const context = await browser.newContext({ ...options, reducedMotion: 'reduce' });
      await context.route('**/*', route =>
        new URL(route.request().url()).origin === server.origin ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const press = locator => options.hasTouch ? locator.tap() : locator.press('Enter');
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const visit = async path => assert.equal((await page.goto(server.origin + path)).status(), 200);
      const fits = async path => assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        path + ' overflows at ' + options.viewport.width + 'px',
      );

      await visit('/games/');
      await fits('/games/');
      await page.locator('.games-cover').evaluate(image => image.decode());
      const gameCard = page.locator('[data-game-topic]:not([hidden])');
      for (const [topic, count] of [['radio', 3], ['orbit', 3], ['field', 4], ['all', 10]]) {
        const filter = page.locator('[data-game-filter="' + topic + '"]');
        await press(filter);
        assert.equal(await filter.getAttribute('aria-pressed'), 'true');
        assert.equal(await gameCard.count(), count);
        assert.equal(await page.locator('[data-game-count]').textContent(), count + ' games');
      }
      const search = page.getByRole('searchbox', { name: 'Search games' });
      await search.fill('Camera Sunlight');
      assert.deepEqual(await gameCard.locator('h3').allTextContents(), ['Keep the Lights On']);
      await press(page.locator('[data-game-filter="radio"]'));
      assert.equal(await gameCard.count(), 0);
      assert.equal(await page.locator('[data-game-count]').textContent(), '0 games');
      await press(page.getByRole('button', { name: 'Clear filters' }));
      assert.equal(await gameCard.count(), 10);
      assert.equal(await search.inputValue(), '');
      assert.equal(await search.evaluate(input => document.activeElement === input), true);
      assert.equal(await page.getByRole('link', { name: 'Pedal trainer' }).getAttribute('href'), '/#pedal-lab');
      const games = await gameCard.evaluateAll(cards => cards.map(card => ({
        play: card.querySelector('a.play').getAttribute('href'),
        lesson: card.querySelector('a.lesson').getAttribute('href'),
      })));
      for (const game of games) {
        await visit(game.play);
        await fits(game.play);
        assert.equal(await page.locator('.play-shell .game-heading').count(), 1);
        assert.equal(await page.locator('.play-shell .game-debrief').count(), 0);
        const debrief = page.locator('main .game-debrief[data-art]');
        assert.equal(await debrief.count(), 1);
        assert.ok(await debrief.locator('.debrief-plan').textContent());
        assert.equal(await debrief.locator('a[href="' + game.lesson + '"]').count(), 1);
      }

      await visit('/quests/');
      await fits('/quests/');
      await page.locator('.catalog-art').evaluate(image => image.decode());
      const lessonCard = page.locator('[data-lesson-topic]:not([hidden])');
      const radio = page.locator('[data-topic-filter="radio"]');
      await press(radio);
      assert.equal(await radio.getAttribute('aria-pressed'), 'true');
      assert.equal(await lessonCard.count(), 5);
      await press(page.locator('[data-topic-filter="all"]'));
      assert.equal(await lessonCard.count(), 19);
      await press(page.locator('.lesson-card-link[href="/quests/follow-the-doppler/"]'));
      await page.waitForURL(server.origin + '/quests/follow-the-doppler/');
      const run = page.locator('[data-run="follow-the-doppler.beginner"]');
      await run.waitFor();
      await fits('/quests/follow-the-doppler/');
      assert.equal(await page.locator('main a[href="/missions/catch-a-whisper/"]').count(), 1);
      await press(run.locator('[data-run-next]'));
      assert.match(await run.locator('[data-run-status]').textContent(), /^1 of /);
      await page.reload();
      assert.match(await run.locator('[data-run-status]').textContent(), /^1 of /);
      assert.deepEqual(errors, []);
      await context.close();
    }

    const noScripts = await browser.newContext({ javaScriptEnabled: false });
    const fallback = await noScripts.newPage();
    await fallback.goto(server.origin + '/games/');
    assert.equal(await fallback.locator('[data-game-topic]:visible').count(), 10);
    assert.equal(await fallback.locator('[data-game-filter]:visible').count(), 0);
    assert.equal(await fallback.getByRole('searchbox').count(), 0);
    await fallback.goto(server.origin + '/quests/');
    assert.equal(await fallback.locator('[data-lesson-topic]:visible').count(), 19);
    assert.equal(await fallback.locator('[data-topic-filter]:visible').count(), 0);
    await noScripts.close();
  } finally {
    await browser.close();
    await server.close();
  }
});
