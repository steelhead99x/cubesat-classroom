// The two ways through a lesson: the tutor prompt and the click-through progress record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { tutorPrompt, parseProgress, serializeProgress, progressKey, firstOpen, mcpSetup } from '../src/lib/lesson-ways.mjs';

const dir = new URL('../src/content/quests/', import.meta.url);
const ids = readdirSync(dir).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3));

test('every lesson gets a prompt at every level that names the MCP tool and the lesson', () => {
  for (const id of ids) {
    const title = readFileSync(new URL(`${id}.md`, dir), 'utf8').match(/^title: (.+)$/m)[1];
    for (const level of ['beginner', 'intermediate', 'professional']) {
      const p = tutorPrompt({ id, title, level, url: `https://cubesatclass.org/quests/${id}/` });
      assert.match(p, /CubeSat Class MCP/);
      assert.ok(p.includes(`get_lesson with quest_id "${id}" and level "${level}"`), `${id} ${level}`);
      assert.ok(p.includes(`https://cubesatclass.org/quests/${id}/`));
      assert.match(p, /Do not ask for my name/);
      assert.doesNotMatch(p, /\b(AI|SI)\b|Super Intelligence/, 'say real-time intelligence');
      assert.ok(p.length < 900, 'short enough to paste on a phone');
    }
  }
});

test('the prompt refuses unknown levels and odd ids', () => {
  assert.throws(() => tutorPrompt({ id: 'first-contact', title: 't', level: 'expert', url: 'u' }));
  assert.throws(() => tutorPrompt({ id: '../x', title: 't', level: 'beginner', url: 'u' }));
});

test('saved progress survives a round trip', () => {
  const state = { done: [2, 0], checked: true, current: 1 };
  assert.deepEqual(parseProgress(serializeProgress(state), 4), { done: [0, 2], checked: true, current: 1 });
});

test('damaged or edited progress is ignored, never thrown', () => {
  for (const raw of [null, '', 'not json', '42', '{"done":"x"}', '{"done":[-1,9,1.5,"2",1,1]}', '{"checked":"yes"}', '{"current":99}']) {
    const p = parseProgress(raw, 4);
    assert.ok(p.done.every(n => Number.isInteger(n) && n >= 0 && n < 4), raw);
    assert.equal(typeof p.checked, 'boolean');
    assert.ok(p.current >= 0 && p.current < 4);
  }
  assert.deepEqual(parseProgress('{"done":[-1,9,1.5,"2",1,1]}', 4).done, [1]);
  assert.equal(parseProgress('{"checked":"yes"}', 4).checked, false);
});

test('the current step defaults to the first open one', () => {
  assert.equal(firstOpen([], 3), 0);
  assert.equal(firstOpen([0, 1], 3), 2);
  assert.equal(firstOpen([0, 1, 2], 3), 2);
  assert.equal(parseProgress('{"done":[0]}', 3).current, 1);
});

test('progress keys hold only the lesson id and level, nothing personal', () => {
  assert.equal(progressKey('first-contact', 'beginner'), 'cubesat.steps.first-contact.beginner');
  assert.equal(mcpSetup('https://github.com/o/r'), 'https://github.com/o/r/tree/main/mcp#install');
});

test('lesson pages say real-time intelligence, never AI or SI', () => {
  for (const file of ['../src/components/LessonSi.astro', '../src/components/LessonWaysHowTo.astro', '../src/components/LessonRunner.astro', '../src/pages/quests/[id].astro']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /\b(AI|SI)\b|Super Intelligence/, file);
  }
});
