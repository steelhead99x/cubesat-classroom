import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { buildExam, indexPool, mulberry32, readiness, readinessNote, studyBuckets, studyDeck } from '../src/exam/exam.mjs';
import { FIGURE_FILES, figureCaption } from '../src/exam/figures.mjs';
import { PLAN } from '../src/exam/plan.mjs';
import { examPrepPaths } from '../src/exam/paths.mjs';
import { parsePool } from '../src/exam/parse-pool.mjs';
import { STORAGE_KEY, emptyProgress, normalizeProgress, parseProgress, recordAnswer, recordExam, progressStore, setDraft, setPlanDay } from '../src/exam/progress.mjs';
import { mediaOrderFromParts, paragraphsFromDocumentXml } from '../scripts/import-exam-pools.mjs';

const pools = {};
for (const id of ['technician', 'general', 'extra']) {
  pools[id] = JSON.parse(readFileSync(new URL(`../src/exam/pools/${id}.json`, import.meta.url), 'utf8'));
}
const catalog = JSON.parse(readFileSync(new URL('../src/exam/pools/catalog.json', import.meta.url), 'utf8'));

const EXPECTED = {
  technician: { questions: 409, exam: 35, passing: 26, withdrawn: [] },
  general: {
    questions: 423,
    exam: 35,
    passing: 26,
    withdrawn: ['G1A04', 'G1C08', 'G1C09', 'G1C10', 'G1E09', 'G6B09', 'G8C01', 'G9C06', 'G9D13'],
  },
  extra: {
    questions: 599,
    exam: 50,
    passing: 37,
    withdrawn: ['E2A13', 'E4D05', 'E6D07', 'E9E10'],
  },
};

function groupCount(pool, id) {
  for (const sub of pool.subelements) {
    const group = sub.groups.find(item => item.id === id);
    if (group) return group.questions.length;
  }
  return 0;
}

test('pool files match the NCVEC syllabus counts and leave out withdrawn questions', () => {
  assert.equal(catalog.storageKey, STORAGE_KEY);
  assert.deepEqual(catalog.levels.map(level => level.id), ['technician', 'general', 'extra']);
  for (const [id, expect] of Object.entries(EXPECTED)) {
    const pool = pools[id];
    const { list, groups } = indexPool(pool);
    assert.equal(pool.questionCount, expect.questions, id);
    assert.equal(list.length, expect.questions, id);
    assert.equal(pool.examQuestions, expect.exam, id);
    assert.equal(pool.passing, expect.passing, id);
    assert.equal(groups.length, expect.exam, id);
    assert.equal(groups.reduce((sum, group) => sum + group.examQuestions, 0), expect.exam, id);
    assert.deepEqual(pool.withdrawn, expect.withdrawn, id);
    const ids = new Set();
    for (const question of list) {
      assert.equal(ids.has(question.id), false, question.id);
      ids.add(question.id);
      assert.equal(question.choices.length, 4, question.id);
      assert.equal(question.choices.every(choice => choice.length > 0), true, question.id);
      assert.ok(question.answer >= 0 && question.answer <= 3, question.id);
      assert.equal(expect.withdrawn.includes(question.id), false, question.id);
    }
    const catalogLevel = catalog.levels.find(level => level.id === id);
    assert.deepEqual(catalogLevel.subelements.flatMap(sub => sub.groups.flatMap(group => group.ids)), list.map(question => question.id));
  }
  assert.equal(groupCount(pools.general, 'G1A'), 10);
  assert.equal(groupCount(pools.general, 'G1C'), 8);
  assert.equal(groupCount(pools.extra, 'E2A'), 12);
  assert.equal(groupCount(pools.extra, 'E4D'), 13);
  assert.equal(groupCount(pools.extra, 'E6D'), 11);
  assert.equal(groupCount(pools.extra, 'E9E'), 10);
});

test('a practice exam draws one question from every group and never a withdrawn one', () => {
  for (const pool of Object.values(pools)) {
    const { groups } = indexPool(pool);
    const banned = new Set(pool.withdrawn);
    for (let seed = 1; seed <= 20; seed += 1) {
      const exam = buildExam(pool, mulberry32(seed));
      assert.equal(exam.length, pool.examQuestions);
      const seenGroups = exam.map(question => question.group);
      assert.deepEqual(new Set(seenGroups), new Set(groups.map(group => group.id)));
      assert.equal(new Set(exam.map(question => question.id)).size, exam.length);
      for (const question of exam) assert.equal(banned.has(question.id), false);
    }
  }
});

test('the parser skips deleted questions, errata fragments, and keeps a glued choice', () => {
  const parsed = parsePool([
    'E1E10 (C) [97.509(m)]',
    'E1E11 – update the citation to read:',
    'SUBELEMENT T1 - SAMPLE RULES [1 Exam Question - 1 Group] 2 Questions',
    'T1A Sample topic',
    'T1A01 (B) [97.1]',
    'What is component 1 in figure T-1?',
    'A. One',
    'B. Two',
    'C. Three',
    'D.A glued choice',
    '~~',
    'T1A04  Question Deleted (section not renumbered)',
    '~~',
    'G1A04 – question deleted',
  ]);
  assert.deepEqual(parsed.withdrawn, ['G1A04', 'T1A04']);
  assert.equal(parsed.subelements.length, 1);
  assert.equal(parsed.subelements[0].groups[0].questions.length, 1);
  const question = parsed.subelements[0].groups[0].questions[0];
  assert.equal(question.id, 'T1A01');
  assert.equal(question.answer, 1);
  assert.equal(question.figure, 'T-1');
  assert.equal(question.choices[3], 'A glued choice');
  assert.equal(figureCaption('T-1'), 'Figure T-1');
  assert.match(figureCaption('E7-3', 'the circuit in Figure E73 when R1 is 10 ohms'), /Figure E7-3/);
  assert.match(figureCaption('E7-3', 'the circuit in Figure E73 when R1 is 10 ohms'), /E73/);
});

test('every figure question has the drawing from the public-release file', () => {
  const counts = {};
  for (const [id, pool] of Object.entries(pools)) {
    const seen = new Set();
    let n = 0;
    for (const question of indexPool(pool).list) {
      if (!question.figure) continue;
      n += 1;
      seen.add(question.figure);
      assert.equal(typeof FIGURE_FILES[question.figure], 'string', question.id);
      const file = new URL(`../public/exam-prep/figures/${FIGURE_FILES[question.figure]}`, import.meta.url);
      const bytes = readFileSync(file);
      const png = bytes[0] === 0x89 && bytes[1] === 0x50;
      const jpg = bytes[0] === 0xff && bytes[1] === 0xd8;
      assert.equal(png || jpg, true, question.figure);
    }
    counts[id] = n;
    assert.deepEqual([...seen].sort(), pool.figures.slice().sort(), id);
  }
  assert.deepEqual(counts, { technician: 12, general: 5, extra: 27 });
  const odd = indexPool(pools.extra).byId.get('E7G07');
  assert.equal(odd.figure, 'E7-3');
  assert.match(odd.prompt, /E73/);
  const pattern = indexPool(pools.extra).byId.get('E9B04');
  assert.equal(pattern.figure, 'E9-2');
  assert.match(pattern.prompt, /E92/);
});

test('drawing order follows the blips in the pool document', () => {
  const rels = '<Relationships><Relationship Id="rId5" Target="media/image1.jpeg"/><Relationship Id="rId6" Target="media/image2.jpeg"/></Relationships>';
  const xml = '<a:blip r:embed="rId6"/><a:blip r:embed="rId5"/>';
  assert.deepEqual(mediaOrderFromParts(xml, rels), ['media/image2.jpeg', 'media/image1.jpeg']);
});

test('superscripts in the pool document stay superscripts', () => {
  const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
    <w:p><w:r><w:t>C. I = E</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r><w:r><w:t> x R</w:t></w:r></w:p>
    </w:body></w:document>`;
  assert.deepEqual(paragraphsFromDocumentXml(xml), ['C. I = E² x R']);
  const ohm = pools.technician.subelements.flatMap(sub => sub.groups).flatMap(group => group.questions).find(question => question.id === 'T5D01');
  assert.equal(ohm.choices[2], 'I = E² x R');
  const vara = pools.general.subelements.flatMap(sub => sub.groups).flatMap(group => group.questions).find(question => question.id === 'G2E02');
  assert.equal(vara.choices[3].startsWith('A DX'), true);
});

test('flashcards favor unseen, then missed', () => {
  const questions = [
    { id: 'T1A01', subelement: 'T1' },
    { id: 'T1A02', subelement: 'T1' },
    { id: 'T1A03', subelement: 'T1' },
  ];
  const progress = emptyProgress();
  progress.questions.T1A02 = { seen: 2, correct: 1, wrong: 1, last: 'wrong' };
  progress.questions.T1A03 = { seen: 1, correct: 1, wrong: 0, last: 'right' };
  const buckets = studyBuckets(questions, progress);
  assert.deepEqual(buckets.unseen.map(question => question.id), ['T1A01']);
  assert.deepEqual(buckets.missed.map(question => question.id), ['T1A02']);
  assert.deepEqual(buckets.known.map(question => question.id), ['T1A03']);
  const deck = studyDeck(questions, progress, mulberry32(4));
  assert.deepEqual(deck.map(question => question.id), ['T1A01', 'T1A02', 'T1A03']);
});

test('readiness compares recent scores with 74% and 88%', () => {
  const pool = pools.technician;
  assert.match(readinessNote([], pool), /No practice exam yet/);
  assert.equal(readiness([{ level: 'technician', correct: 26, total: 35 }], 'technician').band, 'pass');
  assert.equal(readiness([{ level: 'technician', correct: 25, total: 35 }], 'technician').band, 'under');
  assert.equal(readiness([{ level: 'technician', correct: 31, total: 35 }], 'technician').band, 'target');
  assert.equal(readiness([{ level: 'extra', correct: 37, total: 50 }], 'extra').band, 'pass');
  assert.equal(readiness([{ level: 'extra', correct: 44, total: 50 }], 'extra').band, 'target');
  const note = readinessNote([
    { level: 'technician', correct: 20, total: 35 },
    { level: 'technician', correct: 22, total: 35 },
  ], pool);
  assert.match(note, /under the pass mark of 26 of 35/);
  const ready = readinessNote([{ level: 'technician', correct: 32, total: 35 }], pool);
  assert.match(ready, /32 of 35/);
  assert.match(ready, /88%/);
  assert.match(ready, /small sample/);
});

test('progress import keeps question records and drops junk', () => {
  const progress = recordAnswer(recordAnswer(emptyProgress(), 'T1A01', false), 'T1A02', true);
  const saved = recordExam(progress, {
    level: 'technician', correct: 26, total: 35, missed: ['T1A01', 'not-an-id'], picks: { T1A01: 0, nope: 1 }, bySub: { T1: { correct: 5, total: 6 } }, at: 10,
  });
  const text = JSON.stringify({ ...saved, extra: 'no', questions: { ...saved.questions, '../x': { seen: 1 }, T1A01: saved.questions.T1A01 } });
  const loaded = parseProgress(text);
  assert.equal(loaded.questions.T1A01.last, 'wrong');
  assert.equal(loaded.questions.T1A02.last, 'right');
  assert.equal(loaded.questions['../x'], undefined);
  assert.deepEqual(loaded.exams[0].missed, ['T1A01']);
  assert.deepEqual(loaded.exams[0].picks, { T1A01: 0 });
  assert.throws(() => parseProgress('[]'), /not exam progress/);
  assert.throws(() => normalizeProgress({ version: 2 }), /different version/);
  assert.throws(() => parseProgress('{"version":1}'.repeat(20) + 'x'.repeat(500_000)), /too large/);
});

test('the 7-day plan names subelements that exist in the pools', () => {
  assert.deepEqual(PLAN.map(day => day.id), ['1', '2', '3', '4', '5', '6', '7']);
  const byLevel = Object.fromEntries(catalog.levels.map(level => [level.id, new Set(level.subelements.map(sub => sub.id))]));
  const seen = { technician: new Set(), general: new Set(), extra: new Set() };
  for (const day of PLAN) {
    if (!day.level) continue;
    for (const id of day.subelements) {
      assert.equal(byLevel[day.level].has(id), true, id);
      seen[day.level].add(id);
    }
  }
  for (const [level, ids] of Object.entries(byLevel)) assert.deepEqual(seen[level], ids);
  assert.match(PLAN[0].note, /FRN/);
});

test('exam prep pages are listed in the sitemap and the Pages mirror', () => {
  const sitemap = readFileSync(new URL('../src/pages/sitemap.xml.ts', import.meta.url), 'utf8');
  assert.match(sitemap, /examPrepPaths\(\)/);
  const publish = readFileSync(new URL('../scripts/publish-github.mjs', import.meta.url), 'utf8');
  assert.match(publish, /'exam-prep'/);
  const privacy = readFileSync(new URL('../src/pages/privacy.astro', import.meta.url), 'utf8');
  assert.match(privacy, /cubesat\.exam-prep/);
  const nav = readFileSync(new URL('../src/nav.mjs', import.meta.url), 'utf8');
  assert.match(nav, /Exam prep/);
  for (const file of ['index.astro', 'plan.astro', 'formulas.astro', 'sources.astro', 'exam-day.astro', '[level]/index.astro', '[level]/study.astro', '[level]/read.astro', '[level]/exam.astro']) {
    assert.equal(existsSync(new URL(`../src/pages/exam-prep/${file}`, import.meta.url)), true, file);
  }
  assert.equal(examPrepPaths().length, 17);
  for (const level of ['technician', 'general', 'extra']) {
    for (const tail of ['', 'study/', 'read/', 'exam/']) {
      assert.ok(examPrepPaths().includes(`/exam-prep/${level}/${tail}`), `${level} ${tail}`);
    }
  }
  const built = new URL('../dist/sitemap.xml', import.meta.url);
  if (existsSync(built)) {
    const xml = readFileSync(built, 'utf8');
    for (const path of examPrepPaths()) assert.ok(xml.includes(`https://cubesatclass.org${path}`), path);
  }
});

test('published exam-prep copy avoids the banned words', async () => {
  const { readdir } = await import('node:fs/promises');
  const dir = new URL('../src/pages/exam-prep/', import.meta.url);
  const files = [];
  const walk = async (url) => {
    for (const name of await readdir(url, { withFileTypes: true })) {
      const next = new URL(name.name + (name.isDirectory() ? '/' : ''), url);
      if (name.isDirectory()) await walk(next);
      else files.push(next);
    }
  };
  await walk(dir);
  const bad = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    text.split('\n').forEach((line, i) => {
      if (/\b(?:AI|SI)\b/.test(line)) bad.push(`${file.pathname}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});

test('version 1 drafts migrate and another level can start and finish independently', () => {
  const original = { level: 'technician', ids: ['T1A01'], answers: { T1A01: 2 }, cursor: 0 };
  const old = parseProgress(JSON.stringify({ version: 1, questions: {}, exams: [], plan: {}, draft: original }));
  const next = setDraft(old, { level: 'general', ids: ['G1A01'], answers: {}, cursor: 0 });
  assert.deepEqual(next.drafts.technician, original);
  assert.equal(next.drafts.general.level, 'general');
  const at = Date.now();
  const scored = recordExam(next, { level: 'general', total: 35, correct: 28, at });
  const restored = parseProgress(JSON.stringify(scored));
  assert.deepEqual(restored.drafts, { technician: original });
  assert.equal(restored.exams[0].at, at);
  assert.throws(() => parseProgress('{"version":1}'), /not exam progress/);
  assert.throws(() => parseProgress('{"version":1,"questions":{},"plan":{},"exams":{}}'), /not exam progress/);
});

test('a blocked storage getter or failed write keeps the answers in memory', () => {
  const blocked = () => { throw new Error('storage unavailable'); };
  for (const get of [blocked, () => ({ getItem: () => null, setItem: blocked })]) {
    const store = progressStore(get);
    store.write(recordAnswer(store.read(), 'T1A01', true));
    assert.match(store.warning, /only while this page is open/);
    assert.equal(store.read().questions.T1A01.correct, 1);
  }
});

test('an unreadable or newer record is preserved until explicit replacement', () => {
  for (const read of [() => { throw new Error('read failed'); }, () => '{"version":2}', () => '{"version":1}']) {
    let writes = 0;
    const store = progressStore(() => ({ getItem: read, setItem() { writes++; } }));
    store.write(recordAnswer(store.read(), 'G1A02', true));
    assert.equal(writes, 0);
    assert.equal(store.read().questions.G1A02.correct, 1);
    assert.match(store.warning, /only while this page is open/);
    store.write(emptyProgress(), { replace: true });
    assert.equal(writes, 1);
  }
});

test('two tabs checking the same study day leave it checked', () => {
  const done = setPlanDay(emptyProgress(), '1', true);
  const again = setPlanDay(done, '1', true);
  assert.deepEqual(again.plan, { 1: true });
  assert.deepEqual(setPlanDay(again, '1', false).plan, {});
});
