import { h, clear } from './dom.mjs';
import { buildExam, indexPool, readinessNote, scoreExam } from './exam.mjs';
import { appendReview, poolFigure } from './figure-dom.mjs';
import { loadPool } from './load-pool.mjs';
import { clearDraft, progressStore, recordExam, setDraft } from './progress.mjs';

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
    setup?.append(h('p', { text: 'The questions did not load. Reload the page.' }));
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
  function currentDraft() {
    const latest = store.read();
    if (JSON.stringify(latest.drafts[level]) !== JSON.stringify(progress.drafts[level])) {
      session = null;
      showSetup();
      if (note) note.textContent = 'This exam changed in another tab. The latest saved progress is shown.';
      setup.querySelector('[data-continue]:not([hidden]), [data-start]')?.focus();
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

  function showSetup() {
    progress = store.read();
    setup.hidden = false;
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
  }

  function renderQuestion() {
    const exam = questions();
    const question = exam[session.cursor];
    clear(run);
    const position = h('p', { class: 'q-meta', text: `Question ${session.cursor + 1} of ${exam.length}. ${Object.keys(session.answers).length} answered.` });
    const heading = h('h2', { id: 'exam-question', tabindex: '-1', text: question.prompt });
    const form = h('form', { class: 'choices' });
    const set = h('fieldset');
    const legend = h('legend', { class: 'sr-only', text: 'Choose an answer' });
    set.append(legend);
    question.choices.forEach((choice, index) => {
      const input = h('input', { type: 'radio', name: 'answer', value: String(index) });
      if (session.answers[question.id] === index) input.checked = true;
      input.addEventListener('change', () => {
        if (!currentDraft()) return;
        session.answers[question.id] = index;
        persist(setDraft(progress, session));
        // A new answer changes the number of blanks in the submit warning.
        run.querySelector('[data-confirm]')?.remove();
        run.querySelector('[data-confirm-go]')?.remove();
        position.textContent = `Question ${session.cursor + 1} of ${exam.length}. ${Object.keys(session.answers).length} answered.`;
      });
      const label = h('label', { class: 'choice' });
      label.append(input, h('span', { class: 'letter', text: 'ABCD'[index] }), h('span', { text: choice }));
      set.append(label);
    });
    form.append(set);
    form.addEventListener('submit', event => event.preventDefault());
    run.append(position, heading);
    const fig = poolFigure(question, base);
    if (fig) run.append(fig);
    const nav = h('div', { class: 'exam-nav-buttons' });
    const move = (nextCursor) => {
      if (!currentDraft()) return;
      session.cursor = nextCursor;
      persist(setDraft(progress, session));
      renderQuestion();
    };
    if (session.cursor > 0) {
      const back = h('button', { type: 'button', class: 'button quiet', text: 'Back' });
      back.addEventListener('click', () => move(session.cursor - 1));
      nav.append(back);
    }
    const next = h('button', {
      type: 'button',
      class: 'button primary',
      text: session.cursor + 1 < exam.length ? 'Next' : 'Review and submit',
    });
    next.addEventListener('click', () => {
      if (session.cursor + 1 < exam.length) move(session.cursor + 1);
      else confirmSubmit();
    });
    nav.append(next);
    run.append(form, nav, h('p', { class: 'hint', text: 'Keys 1 to 4 pick an answer. N is next.' }));
    heading.focus();
  }

  function confirmSubmit() {
    const exam = questions();
    const blank = exam.filter(question => session.answers[question.id] == null).length;
    if (!blank) { finish(); return; }
    if (run.querySelector('[data-confirm]')) return;
    const note = h('p', { class: 'verdict', 'data-confirm': 'true', text: `${blank} unanswered. Unanswered questions count as wrong.` });
    const go = h('button', { type: 'button', class: 'button primary', 'data-confirm-go': 'true', text: 'Submit anyway' });
    go.addEventListener('click', finish);
    run.append(note, go);
    go.focus();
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
    result.append(h('h2', { tabindex: '-1', text: 'Practice exam result' }), h('p', { class: 'score-line', text: lead }), h('p', { text: readinessNote(progress.exams, pool) }));
    const table = h('table', { class: 'breakdown' });
    const caption = h('caption', { text: 'By subelement' });
    table.append(caption);
    const head = h('tr');
    for (const label of ['Subelement', 'Right', 'Total']) {
      head.append(h('th', { scope: 'col', text: label }));
    }
    table.append(h('thead', {}, [head]));
    const body = h('tbody');
    for (const sub of pool.subelements) {
      const row = score.bySub[sub.id];
      if (!row?.total) continue;
      body.append(h('tr', {}, [
        h('th', { scope: 'row', text: `${sub.id} ${sub.title}` }),
        h('td', { text: String(row.correct) }),
        h('td', { text: String(row.total) }),
      ]));
    }
    table.append(body);
    result.append(table);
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
    again.addEventListener('click', () => { result.hidden = true; showSetup(); });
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
        ask.querySelector('[data-restart-yes]')?.focus();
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
    else showSetup();
  });

  document.addEventListener('keydown', event => {
    if (!session || run.hidden || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('textarea, select, input:not([type="radio"])')) return;
    if (event.key >= '1' && event.key <= '4' && !run.querySelector('[data-confirm]')) {
      const input = run.querySelector(`input[value="${Number(event.key) - 1}"]`);
      if (input instanceof HTMLInputElement) {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      event.preventDefault();
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      const confirm = run.querySelector('[data-confirm-go]');
      if (confirm instanceof HTMLElement) confirm.click();
      else run.querySelector('.exam-nav-buttons .button.primary')?.click();
    }
  });

  showSetup();
}
