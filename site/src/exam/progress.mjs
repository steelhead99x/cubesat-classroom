// Exam-prep progress stays in localStorage. Nothing here is sent to a server.
// The privacy page names STORAGE_KEY.

export const STORAGE_KEY = 'cubesat.exam-prep';
export const PROGRESS_VERSION = 1;
const QID = /^[TGE][0-9][A-Z]\d{2}$/;
const SUB = /^[TGE][0-9]$/;
const LEVELS = new Set(['technician', 'general', 'extra']);
const PLAN_DAYS = new Set(['1', '2', '3', '4', '5', '6', '7']);
const MAX_IMPORT_CHARS = 500_000;
const MAX_EXAMS = 30;

export function emptyProgress() {
  return { version: PROGRESS_VERSION, questions: {}, exams: [], plan: {}, draft: null };
}

function count(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), 100_000);
}

function cleanQuestions(input) {
  const questions = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return questions;
  for (const [id, rec] of Object.entries(input)) {
    if (!QID.test(id) || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    const seen = count(rec.seen);
    const correct = count(rec.correct);
    const wrong = count(rec.wrong);
    if (!seen && !correct && !wrong) continue;
    const last = rec.last === 'right' || rec.last === 'wrong' ? rec.last : (wrong > 0 && correct === 0 ? 'wrong' : 'right');
    questions[id] = { seen, correct, wrong, last };
  }
  return questions;
}

function cleanExams(input) {
  if (!Array.isArray(input)) return [];
  const exams = [];
  for (const exam of input.slice(-MAX_EXAMS)) {
    if (!exam || typeof exam !== 'object' || !LEVELS.has(exam.level)) continue;
    const total = count(exam.total);
    const correct = count(exam.correct);
    if (!total || correct > total) continue;
    const missed = Array.isArray(exam.missed) ? exam.missed.filter(id => QID.test(id)).slice(0, 60) : [];
    const picks = {};
    if (exam.picks && typeof exam.picks === 'object' && !Array.isArray(exam.picks)) {
      for (const [id, value] of Object.entries(exam.picks)) {
        if (!QID.test(id)) continue;
        if (value === 0 || value === 1 || value === 2 || value === 3) picks[id] = value;
        if (Object.keys(picks).length >= 60) break;
      }
    }
    const bySub = {};
    if (exam.bySub && typeof exam.bySub === 'object' && !Array.isArray(exam.bySub)) {
      for (const [id, row] of Object.entries(exam.bySub)) {
        if (!SUB.test(id) || !row || typeof row !== 'object') continue;
        const rowTotal = count(row.total);
        const rowCorrect = count(row.correct);
        if (!rowTotal || rowCorrect > rowTotal) continue;
        bySub[id] = { correct: rowCorrect, total: rowTotal };
      }
    }
    exams.push({
      level: exam.level,
      correct,
      total,
      missed,
      picks,
      bySub,
      at: count(exam.at),
    });
  }
  return exams;
}

function cleanPlan(input) {
  const plan = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return plan;
  for (const id of PLAN_DAYS) if (input[id] === true) plan[id] = true;
  return plan;
}

function cleanDraft(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (!LEVELS.has(input.level) || !Array.isArray(input.ids) || input.ids.length < 1 || input.ids.length > 60) return null;
  if (!input.ids.every(id => QID.test(id))) return null;
  const answers = {};
  if (input.answers && typeof input.answers === 'object' && !Array.isArray(input.answers)) {
    for (const id of input.ids) {
      const value = input.answers[id];
      if (value === 0 || value === 1 || value === 2 || value === 3) answers[id] = value;
    }
  }
  const cursor = count(input.cursor);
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
  return {
    version: PROGRESS_VERSION,
    questions: cleanQuestions(input.questions),
    exams: cleanExams(input.exams),
    plan: cleanPlan(input.plan),
    draft: cleanDraft(input.draft),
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
  return normalizeProgress(data);
}

export function loadProgress(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(storage, progress) {
  storage.setItem(STORAGE_KEY, JSON.stringify(normalizeProgress(progress)));
}

export function recordAnswer(progress, id, correct) {
  const next = normalizeProgress(progress);
  if (!QID.test(id)) return next;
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
  next.exams = cleanExams([...next.exams, result]);
  if (next.draft?.level === result.level) next.draft = null;
  return next;
}

export function setDraft(progress, draft) {
  const next = normalizeProgress(progress);
  next.draft = cleanDraft(draft);
  return next;
}

export function clearDraft(progress) {
  const next = normalizeProgress(progress);
  next.draft = null;
  return next;
}

export function togglePlan(progress, dayId) {
  const next = normalizeProgress(progress);
  if (!PLAN_DAYS.has(String(dayId))) return next;
  if (next.plan[dayId]) delete next.plan[dayId];
  else next.plan[dayId] = true;
  return next;
}
