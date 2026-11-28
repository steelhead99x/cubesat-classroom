import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const layout = readFileSync(join(root, 'site/src/games/game-layout.css'), 'utf8');
const heading = readFileSync(join(root, 'site/src/components/GameHeading.astro'), 'utf8');
const pagesDir = join(root, 'site/src/pages/games');

const pages = [
  'catch-the-pass', 'hold-the-point', 'keep-the-lights-on', 'make-the-link',
  'pick-the-orbit', 'read-the-beacon', 'rockoon-wars', 'recovery-clock',
];

test('shared layout fills the first screen under the site header', () => {
  assert.match(layout, /\.game-page \.play-shell/);
  assert.match(layout, /min-height:\s*calc\(100dvh\s*-\s*var\(--site-header-h\)\)/);
  assert.match(layout, /--site-header-h:\s*4rem/);
});

test('the stage keeps a 16 / 10 aspect ratio and scales inside the play layout', () => {
  assert.match(layout, /aspect-ratio:\s*16\s*\/\s*10/);
  assert.match(layout, /\.play-layout \.stage/);
  assert.match(layout, /max-height:\s*calc\(100dvh/);
});

test('controls sit beside the stage on a wide screen and under it on a phone', () => {
  assert.match(layout, /@media \(min-width: 900px\)/);
  const wide = layout.slice(layout.indexOf('@media (min-width: 900px)'));
  assert.match(wide.slice(0, 900), /grid-template-columns:\s*minmax\(0,\s*1\.65fr\)\s*minmax\(17rem,\s*24rem\)/);
  assert.match(layout, /@media \(orientation: landscape\) and \(max-height: 540px\)/);
  const phone = layout.slice(0, layout.indexOf('@media (min-width: 900px)'));
  assert.match(phone, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(phone, /grid-template-rows:\s*auto\s*auto/);
});

test('shared play controls keep a 44px tap target', () => {
  assert.match(layout, /\.game-page \.play-controls button/);
  const rule = layout.slice(layout.indexOf('.game-page .play-controls button'));
  assert.match(rule.slice(0, 280), /min-height:\s*2\.75rem/);
  assert.match(rule.slice(0, 280), /min-width:\s*2\.75rem/);
});

test('the heading shrinks inside the play shell so the stage stays on screen', () => {
  assert.match(heading, /:global\(\.play-shell\) \.game-heading/);
  assert.match(heading, /@media \(max-height: 540px\)/);
});

test('every game page uses the play shell, a play layout, and a How to play control', () => {
  for (const slug of pages) {
    const src = readFileSync(join(pagesDir, slug + '.astro'), 'utf8');
    assert.match(src, /class="play-shell"/, slug);
    assert.match(src, /play-layout/, slug);
    assert.match(src, /data-help|class="howto"/, slug);
    assert.match(src, /import ['"]\.\.\/\.\.\/games\/game-layout\.css['"]/, slug);
    assert.doesNotMatch(src, /class="shell game-page[^"]*\bpy-\d+/, `${slug} should not keep large page padding`);
  }
  const field = readFileSync(join(pagesDir, '[field].astro'), 'utf8');
  assert.match(field, /class="play-shell"/);
  assert.match(field, /class="roles play-layout"/);
  assert.match(field, /<details class="howto">/);
  assert.match(field, /aria-label="How to play"/);
  assert.match(layout, /\.game-page\[data-field\] \.play-layout/);
});

