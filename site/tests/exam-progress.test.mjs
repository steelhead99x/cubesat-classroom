import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../src/exam/pools/catalog.json' with { type: 'json' };
import {
  emptyProgress, MAX_IMPORT_CHARS, parseProgress, recordAnswer, recordExam, setDraft,
} from '../src/exam/progress.mjs';

const restore = values => parseProgress(JSON.stringify({ ...emptyProgress(), ...values }));
const score = { level: 'technician', correct: 33, total: 35 };

test('imports keep the last 30 valid exams, excluding short quizzes and invalid scores', () => {
  const exams = Array.from({ length: 31 }, (_, at) => ({ ...score, at }));
  exams.push({ ...score, total: 1, correct: 1 }, { ...score, level: 'extra' },
    { ...score, correct: '30' }, { ...score, correct: -1 }, { ...score, correct: 26.5 });
  const saved = restore({ exams });
  assert.deepEqual(saved.exams.map(result => result.at), Array.from({ length: 30 }, (_, i) => i + 1));
});

test('missed cards, picks and score rows belong to this level and agree with the score', () => {
  const [exam, perfect] = restore({ exams: [{
    ...score,
    missed: ['G1A01', 'T1A01', 'T1A01', ['T1A02'], 'T9Z99', 'T1A03', 'T1B02'],
    picks: { T1A01: 1, G1A01: 0, T9Z99: 2, T1A03: 1, T1B02: false },
    bySub: { T1: { correct: 4, total: 6 }, G1: { correct: 4, total: 5 }, T2: { correct: 20, total: 20 } },
  }, { ...score, correct: 35, missed: ['T1A01'], bySub: { T1: { correct: 1, total: 6 } } }] }).exams;
  assert.deepEqual(exam.missed, ['T1A01', 'T1B02']);
  assert.deepEqual(exam.picks, { T1A01: 1 });
  assert.deepEqual(exam.bySub, { T1: { correct: 4, total: 6 } });
  assert.deepEqual(perfect.missed, []);
  assert.deepEqual(perfect.bySub, {});
});

test('damaged counts cannot turn unseen or missed cards into correct answers', () => {
  const wrong = { seen: 1, correct: 0, wrong: 1, last: 'wrong' };
  const saved = restore({ questions: {
    T1A01: { ...wrong, last: 'right' },
    T1A02: { seen: 1 },
    T1A03: { ...wrong, correct: 1 },
    G1A04: wrong, // withdrawn
    T1A05: { ...wrong, seen: { toString: null } },
  } });
  assert.deepEqual(saved.questions, { T1A01: wrong });
});

test('older backups with capped totals retain their last answer', () => {
  const history = { seen: 100000, correct: 65000, wrong: 35001, last: 'wrong' };
  const saved = restore({ questions: { T1A01: history } });
  assert.deepEqual(saved.questions.T1A01, { ...history, seen: 100001 });
});

test('drafts must use one question per group from the selected level and survive an invalid submission', () => {
  const draft = { level: 'technician', ids: ['T1A01'], answers: { T1A01: 2 }, cursor: 0 };
  const fresh = setDraft(emptyProgress(), draft);
  for (const ids of [['G1A01'], ['T1A01', 'T1A02'], ['T9Z99']]) {
    assert.deepEqual(setDraft(fresh, { ...draft, ids }), fresh);
  }
  assert.deepEqual(recordExam(fresh, { ...score, total: 1 }), fresh);
});

test('a full question history with 30 practice exams and drafts fits the export limit and round trips', () => {
  const data = emptyProgress();
  for (const level of catalog.levels) {
    const groups = level.subelements.flatMap(sub => sub.groups);
    const ids = groups.map(group => group.ids[0]);
    const answers = Object.fromEntries(ids.map(id => [id, 0]));
    data.drafts[level.id] = { level: level.id, ids, answers, cursor: ids.length - 1 };
    for (const id of groups.flatMap(group => group.ids)) {
      data.questions[id] = { seen: 100000, correct: 50000, wrong: 50000, last: 'right' };
    }
    const bySub = Object.fromEntries(level.subelements.map(sub => [sub.id, { correct: 0, total: sub.examQuestions }]));
    for (let at = 0; at < 10; at++) {
      data.exams.push({ level: level.id, correct: 0, total: ids.length, missed: ids, picks: answers, bySub, at });
    }
  }
  const updated = recordAnswer(data, 'T1A01', false);
  const text = JSON.stringify(updated, null, 2);
  assert.ok(text.length < MAX_IMPORT_CHARS);
  const restored = parseProgress(text);
  assert.deepEqual(restored.questions.T1A01, { seen: 100001, correct: 50000, wrong: 50001, last: 'wrong' });
  assert.deepEqual(restored, updated);
});

test('legacy limits and missed IDs constrain imported counts', () => {
  const record = restore({
    exams: [{ ...score, correct: 34, missed: ['T1A01'], bySub: { T1: { correct: 6, total: 6 } } }],
    questions: { T1A01: { seen: 100000, correct: 100000, wrong: 500000, last: 'wrong' } },
  });
  assert.deepEqual(record.exams[0].bySub, {});
  assert.deepEqual(record.questions, {});
});
