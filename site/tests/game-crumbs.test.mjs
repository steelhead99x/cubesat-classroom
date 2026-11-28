import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const theme = readFileSync(join(root, 'site/src/theme.css'), 'utf8');
const layout = readFileSync(join(root, 'site/src/games/game-layout.css'), 'utf8');
const field = readFileSync(join(root, 'site/src/pages/games/[field].astro'), 'utf8');

function baseLayer(css) {
  const start = css.indexOf('@layer base {');
  assert.ok(start >= 0, 'expected an @layer base block');
  let depth = 0, i = start + '@layer base '.length;
  assert.equal(css[i], '{');
  const from = i;
  for (; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(from, i + 1);
    }
  }
  throw new Error('unclosed @layer base');
}

test('the base layer does not paint every nav current-page crumb white', () => {
  const block = baseLayer(theme);
  assert.equal(/^\s*nav\s+\[aria-current/m.test(block), false, block.slice(0, 400));
  assert.equal(/^\s*nav\s+a\s*\{/m.test(block), false);
});

test('shared game-layout styles keep the current game name visible and spaced', () => {
  assert.match(layout, /\.game-page nav\.crumbs/);
  assert.match(layout, /\[aria-current="page"\]/);
  assert.match(layout, /column-gap:\s*0\.55rem/);
  const rule = layout.slice(layout.indexOf('.game-page nav.crumbs [aria-current="page"]'));
  assert.match(rule.slice(0, 280), /#14183a|color-ink/);
  assert.doesNotMatch(rule.slice(0, 200), /color:\s*#fff/);
});

test('field game pages use the same breadcrumb with aria-current', () => {
  assert.match(field, /aria-label="Breadcrumb"/);
  assert.match(field, /aria-current="page">\{game\.name\}/);
  assert.match(field, /class="shell game-page/);
});

const pages = [
  'catch-the-pass', 'hold-the-point', 'keep-the-lights-on', 'make-the-link',
  'pick-the-orbit', 'read-the-beacon', 'rockoon-wars',
];
const names = {
  'catch-the-pass': 'Catch the Pass',
  'hold-the-point': 'Hold the Point',
  'keep-the-lights-on': 'Keep the Lights On',
  'make-the-link': 'Make the Link',
  'pick-the-orbit': 'Pick the Orbit',
  'read-the-beacon': 'Read the Beacon',
  'rockoon-wars': 'Rockoon Battle',
};

test('every named game page marks the current name with aria-current="page"', () => {
  for (const slug of pages) {
    const src = readFileSync(join(root, 'site/src/pages/games', slug + '.astro'), 'utf8');
    assert.match(src, /import ['"]\.\.\/\.\.\/games\/game-layout\.css['"]/);
    assert.match(src, /class="shell game-page/);
    assert.match(src, /aria-label="Breadcrumb"/);
    const re = new RegExp(`aria-current="page">${names[slug]}`);
    assert.match(src, re, slug);
  }
});
