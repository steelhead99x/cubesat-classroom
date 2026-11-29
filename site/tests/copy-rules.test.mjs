// House copy rules across the published words: say "real-time intelligence" (never AI or SI),
// name the operator only as hi-kd (no company, no full name), and no [BRACKETED] placeholders
// on live pages. Other projects' policy titles on /open-source/ keep their own names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
function files(dir, ext) {
  const out = [];
  for (const name of readdirSync(join(root, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(root, dir, name);
    if (statSync(path).isDirectory()) out.push(...files(relative(root, path), ext));
    else if (ext.some(e => name.endsWith(e))) out.push(path);
  }
  return out;
}
const published = [
  ...files('site/src/pages', ['.astro', '.md', '.ts']),
  ...files('site/src/components', ['.astro']),
  ...files('site/src/content', ['.md']),
  ...files('hardware', ['.md']),
  join(root, 'README.md'),
];
const POLICY_TITLES = /'(?:Council )?AI(?:-Assisted Contributions)? policy'|'AI coding assistants guide'|'AI-Assisted Contributions Policy'/g;

test('published copy says real-time intelligence, never AI or SI', () => {
  const bad = [];
  for (const path of published) {
    const text = readFileSync(path, 'utf8').replace(POLICY_TITLES, '');
    text.split('\n').forEach((line, i) => { if (/\b(?:AI|SI)\b/.test(line)) bad.push(`${relative(root, path)}:${i + 1}`); });
  }
  assert.deepEqual(bad, []);
});

test('no company or full name for the operator, and no [BRACKETED] placeholders on pages', () => {
  const bad = [];
  for (const path of published) {
    const text = readFileSync(path, 'utf8');
    if (/bitprairie|kyle douglas/i.test(text)) bad.push(`${relative(root, path)}: operator name`);
    if (path.includes('/site/src/pages/') && /\[[A-Z][A-Z0-9 _-]{2,}\]/.test(text)) bad.push(`${relative(root, path)}: placeholder`);
  }
  assert.deepEqual(bad, []);
});
