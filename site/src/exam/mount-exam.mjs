import { h, clear, showPoolError, appendBreakdown } from './dom.mjs';
import { LETTERS, buildExam, indexPool, readinessNote, scoreExam } from './exam.mjs';
import { appendReview, poolFigure } from './figure-dom.mjs';
import { loadPool } from './load-pool.mjs';
import { STORAGE_KEY, clearDraft, progressStore, recordExam, setDraft } from './progress.mjs';

export async function mountExam(root) {
  const level = root.dataset.level;
  const base = root.dataset.base || '';
  const setup = root.querySelector('[data-setup]');
  const run = root.querySelector('[data-run]');
  const result = root.querySelector('[data-result]');
  const study = root.dataset.study;
  const store = progressStore();
  let progress = store.read();
  const note = root.querySelector('[data-save-note]');
  if (note) note.textContent = store.warning;
  let pool;
  try {
    pool = await loadPool(level);
  } catch {
    showPoolError(root);
    return;
  }
  const { byId } = indexPool(pool);
  let session = null;

  function persist(next) {
    progress = store.write(next);
    if (note) note.textContent = store.warning;
  }

  // The stored draft is normalized, with keys in question order. Compare
  // just this level so work in another level or on the study plan can coexist.
  function currentDraft(focus = true) {
    const latest = store.read();
    if (JSON.stringify(latest.drafts[level]) !== JSON.stringify(progress.drafts[level])) {
      session = null;
      showSetup(focus);
      if (note) note.textContent = 'This exam changed in another tab. The latest saved progress is shown.';
      return false;
    }
    progress = latest;
    return true;
  }

  function questions() {
    return session.ids.map(id => byId.get(id)).filter(Boolean);
  }

  function usableDraft(draft) {
    if (!draft || draft.level !== pool.id || draft.ids.length !== pool.examQuestions) return false;
    return draft.ids.every(id => byId.has(id));
  }

  function showSetup(focus = false) {
    progress = store.read();
    setup.hidden = false;
    setup.querySelector('[data-save-help]').hidden = !!store.warning;
    run.hidden = true;
    result.hidden = true;
    const restart = setup.querySelector('[data-restart]');
    if (restart) restart.hidden = true;
    const resume = setup.querySelector('[data-resume]');
    const cont = setup.querySelector('[data-continue]');
    const startBtn = setup.querySelector('[data-start]');
    const draft = usableDraft(progress.drafts[level]) ? progress.drafts[level] : null;
    if (!draft && progress.drafts[level]?.level === pool.id) persist(clearDraft(store.read(), level));
    if (resume) {
      resume.hidden = !draft;
      resume.textContent = draft
        ? `An unfinished practice exam is saved (${Object.keys(draft.answers).length} of ${draft.ids.length} answered).`
        : '';
    }
    if (cont) cont.hidden = !draft;
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = draft ? 'Start over' : 'Start practice exam';
      startBtn.classList.toggle('primary', !draft);
      startBtn.classList.toggle('quiet', !!draft);
    }
    if (focus) (draft ? cont : startBtn)?.focus();
  }

  function move(nextCursor) {
    if (!currentDraft()) return;
    session.cursor = nextCursor;
    persist(setDraft(progress, session));
    renderQuestion();
  }

  function renderQuestion() {
    const question = byId.get(session.ids[session.cursor]);
    clear(run);
    const progressText = () => `Question ${session.cursor + 1} of ${session.ids.length}. ${Object.keys(session.answers).length} answered.`;
    const position = h('p', { id: 'exam-position', class: 'q-meta', text: progressText() });
    const heading = h('h2', { id: 'exam-question', 'aria-describedby': 'exam-position', tabindex: '-1', text: question.prompt });
    const set = h('fieldset', { class: 'choices', 'aria-labelledby': 'exam-question' });
    const legend = h('legend', { class: 'sr-only', text: 'Choose an answer' });
    set.append(legend);
    question.choices.forEach((choice, index) => {
      const input = h('input', { type: 'radio', name: 'answer', value: String(index) });
      if (session.answers[question.id] === index) input.checked = true;
      input.addEventListener('change', () => {
        if (!currentDraft()) return;
        session.answers[question.id] = index;
        persist(setDraft(progress, session));
        // The review reflects the answers at the time it was opened.
        run.querySelector('[data-review]')?.remove();
        position.textContent = progressText();
      });
      const label = h('label', { class: 'choice' });
      label.append(input, h('span', { class: 'letter', text: LETTERS[index] }), h('span', { text: choice }));
      set.append(label);
    });
    run.append(position, heading);
    const fig = poolFigure(question, base);
    if (fig) run.append(fig);
    const nav = h('div', { class: 'exam-nav-buttons' });
    if (session.cursor > 0) {
      const back = h('button', { type: 'button', class: 'button quiet', text: 'Back' });
      back.addEventListener('click', () => move(session.cursor - 1));
      nav.append(back);
    }
    const last = session.cursor + 1 === session.ids.length;
    if (!last) {
      const next = h('button', { type: 'button', class: 'button primary', text: 'Next' });
      next.addEventListener('click', () => move(session.cursor + 1));
      nav.append(next);
    }
    const review = h('button', {
      type: 'button', class: last ? 'button primary' : 'button quiet', text: 'Review answers',
    });
    review.addEventListener('click', reviewAnswers);
    nav.append(review);
    const hint = last ? 'N opens review.' : 'N goes to the next question.';
    run.append(set, nav, h('p', { class: 'hint', text: `Keys 1–4 choose an answer. ${hint}` }));
    heading.focus();
  }

  function reviewAnswers() {
    if (!currentDraft()) return;
    const existing = run.querySelector('[data-confirm]');
    if (existing) return existing.focus();
    const exam = questions();
    const blank = exam.filter(question => session.answers[question.id] == null).length;
    const panel = h('div', { class: 'q-run', 'data-review': 'true' });
    const message = h('p', {
      id: 'review-note', class: 'verdict', 'data-confirm': 'true', tabindex: '-1',
      text: blank
        ? `${blank} unanswered. Blank answers count as wrong.`
        : `${exam.length} answered. You can still change your answers before submitting.`,
    });
    const select = h('select');
    exam.forEach((question, i) => {
      const answer = LETTERS[session.answers[question.id]] ?? 'Blank';
      select.add(new Option(`Question ${i + 1} · ${answer}`, String(i)));
    });
    if (blank) select.selectedIndex = exam.findIndex(question => session.answers[question.id] == null);
    const picker = h('label', { text: 'Check an answer' }, [select]);
    const jump = h('button', { type: 'button', class: 'button quiet', text: 'Go to question' });
    jump.addEventListener('click', () => move(select.selectedIndex));
    const submit = h('button', {
      type: 'button', class: 'button primary', 'data-confirm-go': 'true',
      'aria-describedby': 'review-note', text: blank ? 'Submit anyway' : 'Submit exam',
    });
    submit.addEventListener('click', finish);
    panel.append(message, h('div', { class: 'tool-bar' }, [picker, jump, submit]));
    run.append(panel);
    message.focus();
  }

  function finish() {
    if (!currentDraft()) return;
    const exam = questions();
    const score = scoreExam(pool, exam, session.answers);
    persist(recordExam(progress, score));
    session = null;
    setup.hidden = true;
    run.hidden = true;
    result.hidden = false;
    clear(result);
    const lead = score.passed
      ? `${score.correct} of ${score.total}. This practice exam met the pass mark of ${pool.passing}.`
      : `${score.correct} of ${score.total}. This practice exam is under the pass mark of ${pool.passing}.`;
    result.append(h('h2', { tabindex: '-1', text: 'Practice exam result' }), h('p', { class: 'score-line', text: lead }));
    if (progress.exams.filter(exam => exam.level === pool.id).length > 1) {
      result.append(h('p', { text: readinessNote(progress.exams, pool) }));
    }
    appendBreakdown(result, pool, score);
    if (score.missed.length) {
      if (store.warning) {
        result.append(h('p', { text: 'Review the questions below before leaving this page. This browser could not save your results.' }));
      } else {
        const link = h('a', { href: `${study}?misses=last`, text: `Study the ${score.missed.length} you missed` });
        result.append(h('p', {}, [link]));
      }
      const missedWrap = h('div', { class: 'missed-list' });
      missedWrap.append(h('h3', { text: 'Missed questions' }));
      for (const id of score.missed) {
        const question = byId.get(id);
        if (question) appendReview(missedWrap, question, { picks: score.picks, base });
      }
      result.append(missedWrap);
    } else {
      result.append(h('p', { text: 'Nothing missed on this practice exam.' }));
    }
    const again = h('button', { type: 'button', class: 'button quiet', text: 'Start another' });
    again.addEventListener('click', () => showSetup(true));
    result.append(again);
    result.querySelector('h2')?.focus();
  }

  function start(draft) {
    if (note) note.textContent = store.warning;
    if (draft) session = { level: pool.id, ids: draft.ids.slice(), answers: { ...draft.answers }, cursor: draft.cursor };
    else {
      const exam = buildExam(pool);
      session = { level: pool.id, ids: exam.map(question => question.id), answers: {}, cursor: 0 };
      persist(setDraft(progress, session));
    }
    setup.hidden = true;
    result.hidden = true;
    run.hidden = false;
    renderQuestion();
  }

  setup.querySelector('[data-start]')?.addEventListener('click', () => {
    progress = store.read();
    if (usableDraft(progress.drafts[level])) {
      const ask = setup.querySelector('[data-restart]');
      if (ask) {
        ask.hidden = false;
        ask.querySelector('[data-restart-cancel]')?.focus();
      }
      return;
    }
    start(null);
  });
  setup.querySelector('[data-restart-yes]')?.addEventListener('click', () => {
    if (currentDraft()) start(null);
  });
  setup.querySelector('[data-restart-cancel]')?.addEventListener('click', () => {
    const ask = setup.querySelector('[data-restart]');
    if (ask) ask.hidden = true;
    setup.querySelector('[data-continue]')?.focus();
  });
  setup.querySelector('[data-continue]')?.addEventListener('click', () => {
    progress = store.read();
    if (usableDraft(progress.drafts[level])) start(progress.drafts[level]);
    else showSetup(true);
  });

  run.addEventListener('keydown', event => {
    if (!session || run.hidden || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('[data-review]')) return;
    if (/^[1-4]$/.test(event.key)) {
      const input = run.querySelector(`input[value="${Number(event.key) - 1}"]`);
      input?.click();
      event.preventDefault();
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      if (session.cursor + 1 < session.ids.length) move(session.cursor + 1);
      else reviewAnswers();
    }
  });

  function refreshDraft() {
    // Ignore writes to other levels and never pull focus out of the page menu.
    currentDraft(root.contains(document.activeElement));
  }
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) refreshDraft();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshDraft();
  });
  showSetup();
}
