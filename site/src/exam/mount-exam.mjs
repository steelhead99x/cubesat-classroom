import { h, clear } from './dom.mjs';
import { buildExam, figureNote, indexPool, readinessNote, scoreExam } from './exam.mjs';
import { loadPool } from './load-pool.mjs';
import { clearDraft, loadProgress, recordExam, saveProgress, setDraft } from './progress.mjs';

export async function mountExam(root) {
  const level = root.dataset.level;
  const setup = root.querySelector('[data-setup]');
  const run = root.querySelector('[data-run]');
  const result = root.querySelector('[data-result]');
  const sources = root.dataset.sources;
  const study = root.dataset.study;
  let progress = loadProgress(localStorage);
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
    progress = next;
    try { saveProgress(localStorage, progress); }
    catch { root.querySelector('[data-save-note]')?.replaceChildren('Could not save in this browser.'); }
  }

  function questions() {
    return session.ids.map(id => byId.get(id)).filter(Boolean);
  }

  function usableDraft(draft) {
    if (!draft || draft.level !== pool.id || draft.ids.length !== pool.examQuestions) return false;
    return draft.ids.every(id => byId.has(id));
  }

  function showSetup() {
    setup.hidden = false;
    run.hidden = true;
    result.hidden = true;
    const resume = setup.querySelector('[data-resume]');
    const cont = setup.querySelector('[data-continue]');
    const draft = usableDraft(progress.draft) ? progress.draft : null;
    if (resume) {
      resume.hidden = !draft;
      resume.textContent = draft
        ? `An unfinished practice exam is saved (${Object.keys(draft.answers).length} of ${draft.ids.length} answered).`
        : '';
    }
    if (cont) cont.hidden = !draft;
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
        session.answers[question.id] = index;
        persist(setDraft(progress, session));
        position.textContent = `Question ${session.cursor + 1} of ${exam.length}. ${Object.keys(session.answers).length} answered.`;
      });
      const label = h('label', { class: 'choice' });
      label.append(input, h('span', { class: 'letter', text: 'ABCD'[index] }), h('span', { text: choice }));
      set.append(label);
    });
    form.append(set);
    form.addEventListener('submit', event => event.preventDefault());
    run.append(position, heading);
    if (question.figure) {
      const note = h('p', { class: 'figure-note' });
      note.append(figureNote(question.figure), ' ');
      note.append(h('a', { href: sources, text: 'The NCVEC release is on the sources page.' }));
      run.append(note);
    }
    const nav = h('div', { class: 'exam-nav-buttons' });
    const move = (nextCursor) => {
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
    run.append(form, nav);
    heading.focus();
  }

  function confirmSubmit() {
    const exam = questions();
    const blank = exam.filter(question => session.answers[question.id] == null).length;
    if (!blank) { finish(); return; }
    if (run.querySelector('[data-confirm]')) return;
    const note = h('p', { class: 'verdict', 'data-confirm': 'true', text: `${blank} unanswered. Unanswered questions count as wrong.` });
    const go = h('button', { type: 'button', class: 'button primary', text: 'Submit anyway' });
    go.addEventListener('click', finish);
    run.append(note, go);
    go.focus();
  }

  function finish() {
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
    for (const label of ['Subelement', 'Correct', 'On this exam']) {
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
      const link = h('a', { href: `${study}?misses=last`, text: `Study the ${score.missed.length} you missed` });
      result.append(h('p', {}, [link]));
      const missedWrap = h('div', { class: 'missed-list' });
      missedWrap.append(h('h3', { text: 'Missed questions' }));
      for (const id of score.missed) {
        const question = byId.get(id);
        if (!question) continue;
        const item = h('article', { class: 'read-q' });
        item.append(h('p', { class: 'q-meta', text: question.id }), h('p', { text: question.prompt }));
        const list = h('ol', { class: 'read-choices', type: 'A' });
        question.choices.forEach((choice, index) => {
          const li = h('li', { text: choice });
          if (index === question.answer) {
            li.className = 'correct';
            li.prepend(h('strong', { text: 'Correct. ' }));
          }
          list.append(li);
        });
        item.append(list);
        missedWrap.append(item);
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
    persist(clearDraft(progress));
    start(null);
  });
  setup.querySelector('[data-continue]')?.addEventListener('click', () => {
    if (usableDraft(progress.draft)) start(progress.draft);
  });
  showSetup();
}
