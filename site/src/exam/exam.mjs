// Practice-exam rules and flashcard order. Question text stays in the pool JSON.

export const LETTERS = ['A', 'B', 'C', 'D'];
export const PASS_FRACTION = 0.74;
export const TARGET_FRACTION = 0.88;

/** Deterministic 0..1 generator for tests. */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, rng = Math.random) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function indexPool(pool) {
  const byId = new Map();
  const groups = [];
  const list = [];
  for (const sub of pool.subelements) {
    for (const group of sub.groups) {
      const questions = group.questions.map(question => ({
        ...question,
        subelement: sub.id,
        subelementTitle: sub.title,
        group: group.id,
        groupTitle: group.title,
      }));
      for (const question of questions) {
        byId.set(question.id, question);
        list.push(question);
      }
      groups.push({
        id: group.id,
        subelement: sub.id,
        examQuestions: group.examQuestions,
        questions,
      });
    }
  }
  return { byId, groups, list };
}

/** One question from each group, then shuffled. Same counts as the written exam. */
export function buildExam(pool, rng = Math.random) {
  const { groups } = indexPool(pool);
  const picked = [];
  for (const group of groups) {
    const n = group.examQuestions;
    if (group.questions.length < n) {
      throw new Error(`${group.id} has ${group.questions.length} questions and the exam needs ${n}`);
    }
    picked.push(...shuffle(group.questions, rng).slice(0, n));
  }
  if (picked.length !== pool.examQuestions) {
    throw new Error(`${pool.id} built ${picked.length} questions; the exam is ${pool.examQuestions}`);
  }
  const ids = new Set(picked.map(question => question.id));
  if (ids.size !== picked.length) throw new Error(`${pool.id} exam repeated a question`);
  return shuffle(picked, rng);
}

export function scoreExam(pool, exam, answers) {
  const bySub = {};
  for (const sub of pool.subelements) bySub[sub.id] = { correct: 0, total: 0 };
  const missed = [];
  let correct = 0;
  for (const question of exam) {
    const row = bySub[question.subelement];
    row.total += 1;
    if (answers[question.id] === question.answer) {
      correct += 1;
      row.correct += 1;
    } else {
      missed.push(question.id);
    }
  }
  return {
    level: pool.id,
    correct,
    total: exam.length,
    passed: correct >= pool.passing,
    missed,
    bySub,
    at: Date.now(),
  };
}

export function filterQuestions(list, { subelements, ids } = {}) {
  let out = list;
  if (subelements?.length) {
    const want = new Set(subelements);
    out = out.filter(question => want.has(question.subelement));
  }
  if (ids) {
    const want = new Set(ids);
    out = out.filter(question => want.has(question.id));
  }
  return out;
}

/** Unseen first, then last-answered wrong, then the rest. */
export function studyBuckets(questions, progress) {
  const unseen = [];
  const missed = [];
  const known = [];
  for (const question of questions) {
    const rec = progress.questions?.[question.id];
    if (!rec?.seen) unseen.push(question);
    else if (rec.last === 'wrong') missed.push(question);
    else known.push(question);
  }
  return { unseen, missed, known };
}

export function studyDeck(questions, progress, rng = Math.random) {
  const { unseen, missed, known } = studyBuckets(questions, progress);
  return [...shuffle(unseen, rng), ...shuffle(missed, rng), ...shuffle(known, rng)];
}

export function subStats(ids, progress) {
  let unseen = 0;
  let missed = 0;
  let known = 0;
  for (const id of ids) {
    const rec = progress.questions?.[id];
    if (!rec?.seen) unseen += 1;
    else if (rec.last === 'wrong') missed += 1;
    else known += 1;
  }
  return { unseen, missed, known, total: ids.length };
}

export function readiness(exams, levelId) {
  const recent = (exams ?? []).filter(exam => exam.level === levelId).slice(-3);
  if (!recent.length) return { count: 0, average: null, band: 'none', recent };
  const average = recent.reduce((sum, exam) => sum + exam.correct / exam.total, 0) / recent.length;
  let band = 'under';
  if (average >= TARGET_FRACTION - 1e-9) band = 'target';
  else if (average >= PASS_FRACTION - 1e-9) band = 'pass';
  return { count: recent.length, average, band, recent };
}

export function readinessNote(exams, pool) {
  const mark = `${pool.passing} of ${pool.examQuestions}`;
  const result = readiness(exams, pool.id);
  if (!result.count) return `No practice exam yet. The pass mark is ${mark}. A steadier target is 88%.`;
  const last = result.recent[result.recent.length - 1];
  const lead = result.count === 1
    ? `Your last practice exam was ${last.correct} of ${last.total}.`
    : `Your last ${result.count} practice exams averaged ${Math.round(result.average * 100)}%.`;
  const sample = result.count === 1 ? ' One exam is a small sample.' : '';
  if (result.band === 'under') return `${lead} That is under the pass mark of ${mark}.${sample}`;
  if (result.band === 'pass') return `${lead} That meets the pass mark of ${mark}. 88% leaves more room on exam day.${sample}`;
  return `${lead} That is at or above the 88% target.${sample}`;
}

export function figureNote(figure) {
  if (!figure) return '';
  return `This question uses Figure ${figure} from the NCVEC pool. The drawing is not shown here.`;
}
