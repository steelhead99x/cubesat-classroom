// Exam-prep progress stays in localStorage. Nothing here is sent to a server.
// The privacy page names STORAGE_KEY.

import catalog from './pools/catalog.json' with { type: 'json' };

export const STORAGE_KEY = 'cubesat.exam-prep';
export const PROGRESS_VERSION = 1;
// Index just the catalog. Importing a backup never loads the three question pools.
const LEVELS = new Map(catalog.levels.map(level => [level.id, level]));
const QUESTIONS = new Map();
for (const level of LEVELS.values()) {
  for (const sub of level.subelements) {
    for (const group of sub.groups) {
      for (const id of group.ids) QUESTIONS.set(id, { level: level.id, group: group.id, topic: sub.id });
    }
  }
}
const PLAN_DAYS = new Set(['1', '2', '3', '4', '5', '6', '7']);
export const MAX_IMPORT_CHARS = 500_000;
const MAX_EXAMS = 30;

export function emptyProgress() {
  return { version: PROGRESS_VERSION, questions: {}, exams: [], plan: {}, drafts: {} };
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function cleanQuestions(input) {
  const questions = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return questions;
  for (const [id, rec] of Object.entries(input)) {
    if (!QUESTIONS.has(id) || !rec) continue;
    const { correct, wrong } = rec;
    if (!isCount(correct) || !isCount(wrong)) continue;
    const seen = correct + wrong;
    // Early v1 backups capped each counter separately at 100,000.
    const capped = rec.seen === 100_000 && seen > rec.seen && correct <= 100_000 && wrong <= 100_000;
    if (!isCount(seen) || !seen || (rec.seen !== seen && !capped)) continue;
    // A partial record cannot establish which answer was last if both outcomes occurred.
    const last = !correct ? 'wrong' : !wrong ? 'right' : rec.last;
    if (last === 'right' || last === 'wrong') questions[id] = { seen, correct, wrong, last };
  }
  return questions;
}

function cleanBreakdown(exam, level, missed) {
  const bySub = {};
  let right = 0;
  let wrong = 0;
  for (const sub of level.subelements) {
    const row = exam.bySub?.[sub.id];
    if (row?.total !== sub.examQuestions || !isCount(row.correct) || row.correct > row.total) continue;
    const knownMisses = missed.filter(id => QUESTIONS.get(id).topic === sub.id).length;
    if (knownMisses > row.total - row.correct) continue;
    right += row.correct;
    wrong += row.total - row.correct;
    bySub[sub.id] = { correct: row.correct, total: row.total };
  }
  // Older exports may have a partial breakdown. Keep only compatible totals.
  return right <= exam.correct && wrong <= exam.total - exam.correct ? bySub : {};
}

function cleanExams(input) {
  if (!Array.isArray(input)) return [];
  const exams = [];
  for (let i = input.length - 1; i >= 0 && exams.length < MAX_EXAMS; i--) {
    const exam = input[i];
    const level = LEVELS.get(exam?.level);
    if (!level || exam.total !== level.examQuestions || !isCount(exam.correct) || exam.correct > exam.total) continue;
    const { total, correct } = exam;
    // An exam draws one question per group. A missed card can also have a pick.
    const groups = new Map();
    const accept = id => {
      const question = QUESTIONS.get(id);
      if (question?.level !== level.id) return false;
      if (groups.has(question.group)) return groups.get(question.group) === id;
      groups.set(question.group, id);
      return true;
    };
    const missed = [];
    if (Array.isArray(exam.missed)) {
      for (const id of new Set(exam.missed)) {
        if (missed.length === total - correct) break;
        if (accept(id)) missed.push(id);
      }
    }
    const picks = {};
    if (exam.picks && typeof exam.picks === 'object' && !Array.isArray(exam.picks)) {
      for (const [id, value] of Object.entries(exam.picks)) {
        if (!isCount(value) || value > 3 || !accept(id)) continue;
        picks[id] = value;
      }
    }
    exams.push({
      level: level.id,
      correct,
      total,
      missed,
      picks,
      bySub: cleanBreakdown(exam, level, missed),
      at: isCount(exam.at) && exam.at <= 8.64e15 ? exam.at : 0,
    });
  }
  return exams.reverse();
}

function cleanPlan(input) {
  const plan = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return plan;
  for (const id of PLAN_DAYS) if (input[id] === true) plan[id] = true;
  return plan;
}

function cleanDraft(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const level = LEVELS.get(input.level);
  if (!level || !Array.isArray(input.ids) || !input.ids.length || input.ids.length > level.examQuestions) return null;
  const groups = new Set();
  for (const id of input.ids) {
    const question = QUESTIONS.get(id);
    if (question?.level !== level.id || groups.has(question.group)) return null;
    groups.add(question.group);
  }
  const answers = {};
  if (input.answers && typeof input.answers === 'object' && !Array.isArray(input.answers)) {
    for (const id of input.ids) {
      const value = input.answers[id];
      if (value === 0 || value === 1 || value === 2 || value === 3) answers[id] = value;
    }
  }
  const cursor = isCount(input.cursor) ? input.cursor : 0;
  return {
    level: input.level,
    ids: input.ids.slice(),
    answers,
    cursor: Math.min(cursor, input.ids.length - 1),
  };
}

/** Throws when the file is not a progress record we can store. */
export function normalizeProgress(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('That file is not exam progress.');
  if (input.version !== PROGRESS_VERSION) throw new Error('That file is from a different version.');
  // Earlier version 1 exports had a single draft for all three levels.
  const drafts = {};
  const legacy = cleanDraft(input.draft);
  if (legacy) drafts[legacy.level] = legacy;
  for (const level of LEVELS.keys()) {
    const draft = cleanDraft(input.drafts?.[level]);
    if (draft?.level === level) drafts[level] = draft;
  }
  return {
    version: PROGRESS_VERSION,
    questions: cleanQuestions(input.questions),
    exams: cleanExams(input.exams),
    plan: cleanPlan(input.plan),
    drafts,
  };
}

export function parseProgress(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT_CHARS) throw new Error('That file is too large to import.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not exam progress.');
  }
  const progress = normalizeProgress(data);
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(data.questions) || !Array.isArray(data.exams) || !record(data.plan)) {
    throw new Error('That file is not exam progress.');
  }
  return progress;
}

// Accessing localStorage itself can throw on school devices. Keep the activity
// usable in memory, and read fresh data before each edit when storage works.
export function progressStore(getStorage = () => localStorage) {
  let memory = emptyProgress();
  let temporary = false;
  function read() {
    if (!temporary) {
      try {
        const raw = getStorage().getItem(STORAGE_KEY);
        memory = raw == null ? emptyProgress() : parseProgress(raw);
      } catch {
        temporary = true;
      }
    }
    return memory;
  }
  function write(next, { replace = false } = {}) {
    memory = normalizeProgress(next);
    // We could not read the existing record, or a previous write failed.
    // Retry only after an explicit import or reset, never on a routine edit.
    if (temporary && !replace) return memory;
    try {
      getStorage().setItem(STORAGE_KEY, JSON.stringify(memory));
      temporary = false;
    } catch {
      temporary = true;
    }
    return memory;
  }
  return {
    read, write,
    get warning() { return temporary ? 'Could not save in this browser. Changes last only while this page is open.' : ''; },
  };
}

export function recordAnswer(progress, id, correct) {
  const next = normalizeProgress(progress);
  if (!QUESTIONS.has(id) || typeof correct !== 'boolean' || next.questions[id]?.seen === Number.MAX_SAFE_INTEGER) return next;
  const prev = next.questions[id] ?? { seen: 0, correct: 0, wrong: 0, last: 'right' };
  next.questions[id] = {
    seen: prev.seen + 1,
    correct: prev.correct + (correct ? 1 : 0),
    wrong: prev.wrong + (correct ? 0 : 1),
    last: correct ? 'right' : 'wrong',
  };
  return next;
}

export function recordExam(progress, result) {
  const next = normalizeProgress(progress);
  const [exam] = cleanExams([result]);
  if (!exam) return next;
  next.exams = [...next.exams, exam].slice(-MAX_EXAMS);
  delete next.drafts[exam.level];
  return next;
}

export function setDraft(progress, draft) {
  const next = normalizeProgress(progress);
  const valid = cleanDraft(draft);
  if (valid) next.drafts[valid.level] = valid;
  return next;
}

export function clearDraft(progress, level) {
  const next = normalizeProgress(progress);
  delete next.drafts[level];
  return next;
}

export function setPlanDay(progress, dayId, checked) {
  const next = normalizeProgress(progress);
  if (!PLAN_DAYS.has(String(dayId))) return next;
  if (checked) next.plan[dayId] = true;
  else delete next.plan[dayId];
  return next;
}
