import { h, clear } from './dom.mjs';
import { figureNote, filterQuestions, indexPool, studyBuckets, studyDeck } from './exam.mjs';
import { loadPool } from './load-pool.mjs';
import { loadProgress, recordAnswer, saveProgress } from './progress.mjs';

function params() {
  return new URLSearchParams(location.search);
}

function selectedSubs() {
  const query = params();
  const many = query.get('subs');
  if (many) return many.split(',').map(item => item.trim()).filter(Boolean);
  const one = query.get('sub');
  return one ? [one] : [];
}

export async function mountStudy(root) {
  const level = root.dataset.level;
  const card = root.querySelector('[data-card]');
  const counts = root.querySelector('[data-counts]');
  const banner = root.querySelector('[data-banner]');
  const select = root.querySelector('[data-sub]');
  const sources = root.dataset.sources;
  let progress = loadProgress(localStorage);
  let saveError = '';
  let pool;
  try {
    pool = await loadPool(level);
  } catch {
    if (counts) counts.textContent = 'The questions did not load. Reload the page.';
    return;
  }
  const { list } = indexPool(pool);
  let deck = [];
  let cursor = 0;
  let revealed = false;
  const requeued = new Set();

  const missesMode = () => {
    const mode = params().get('misses');
    return mode === 'last' || mode === 'all' ? mode : '';
  };

  function currentList() {
    let questions = list;
    const subs = selectedSubs();
    if (subs.length) questions = filterQuestions(questions, { subelements: subs });
    const mode = missesMode();
    if (mode === 'last') {
      const exam = [...progress.exams].reverse().find(item => item.level === pool.id);
      questions = filterQuestions(questions, { ids: exam?.missed ?? [] });
    } else if (mode === 'all') {
      const ids = questions.filter(question => progress.questions[question.id]?.last === 'wrong').map(question => question.id);
      questions = filterQuestions(questions, { ids });
    }
    return questions;
  }

  function paintCounts(questions) {
    const buckets = studyBuckets(questions, progress);
    if (counts) {
      const line = questions.length
        ? `${buckets.unseen.length} unseen, ${buckets.missed.length} missed, ${buckets.known.length} answered right last time.`
        : 'Nothing in this filter.';
      counts.textContent = saveError ? `${line} ${saveError}` : line;
    }
    if (!banner) return;
    const subs = selectedSubs();
    const mode = missesMode();
    if (mode === 'last') banner.textContent = 'These are the questions missed on your last practice exam for this level.';
    else if (mode === 'all') banner.textContent = 'These are questions you last answered wrong.';
    else if (subs.length > 1) banner.textContent = `Showing ${subs.join(', ')}.`;
    else banner.textContent = '';
    banner.hidden = !banner.textContent;
  }

  function persist() {
    try {
      saveProgress(localStorage, progress);
      saveError = '';
    } catch {
      saveError = 'Could not save in this browser.';
    }
  }

  function showDone() {
    clear(card);
    const questions = currentList();
    paintCounts(questions);
    card.append(
      h('h2', { text: 'End of this deck' }),
      h('p', { text: 'Unseen cards come first on the next pass, then the ones you still have wrong.' }),
      h('button', { type: 'button', class: 'button primary', text: 'Start this deck again' }),
    );
    card.querySelector('button').addEventListener('click', () => rebuild());
  }

  function showCard() {
    const question = deck[cursor];
    if (!question) { showDone(); return; }
    clear(card);
    paintCounts(currentList());
    const heading = h('h2', { id: 'study-question', tabindex: '-1', text: question.prompt });
    const meta = h('p', { class: 'q-meta', text: `${question.id} · ${question.subelement} ${question.subelementTitle}` });
    const choices = h('div', { class: 'choices', role: 'group', 'aria-labelledby': 'study-question' });
    question.choices.forEach((choice, index) => {
      const button = h('button', { type: 'button', class: 'choice' });
      button.append(h('span', { class: 'letter', text: 'ABCD'[index] }), h('span', { text: choice }));
      button.addEventListener('click', () => answer(index));
      choices.append(button);
    });
    card.append(meta, heading);
    if (question.figure) {
      const note = h('p', { class: 'figure-note' });
      note.append(figureNote(question.figure), ' ');
      note.append(h('a', { href: sources, text: 'The NCVEC release is on the sources page.' }));
      card.append(note);
    }
    card.append(choices);
    const live = h('p', { class: 'verdict', 'aria-live': 'polite' });
    card.append(live);
    if (cursor > 0) heading.focus();
  }

  function answer(index) {
    if (revealed) return;
    const question = deck[cursor];
    if (!question) return;
    revealed = true;
    const right = index === question.answer;
    progress = recordAnswer(progress, question.id, right);
    persist();
    const buttons = card.querySelectorAll('.choice');
    buttons.forEach((button, i) => {
      button.disabled = true;
      if (i === question.answer) {
        button.classList.add('is-right');
        button.append(h('span', { class: 'mark', text: 'Correct' }));
      } else if (i === index) {
        button.classList.add('is-wrong');
        button.append(h('span', { class: 'mark', text: 'Not this one' }));
      }
    });
    const live = card.querySelector('.verdict');
    const letter = 'ABCD'[question.answer];
    const verdict = right
      ? `Right. ${letter}. ${question.choices[question.answer]}`
      : `Wrong. The correct answer is ${letter}. ${question.choices[question.answer]}`;
    live.textContent = question.rule ? `${verdict} Pool citation: ${question.rule}.` : verdict;
    if (!right && !requeued.has(question.id)) {
      requeued.add(question.id);
      deck.push(question);
    }
    const next = h('button', { type: 'button', class: 'button primary', text: cursor + 1 < deck.length ? 'Next card' : 'Finish' });
    next.addEventListener('click', () => {
      cursor += 1;
      revealed = false;
      showCard();
    });
    card.append(next);
    next.focus();
    paintCounts(currentList());
  }

  function rebuild() {
    requeued.clear();
    deck = studyDeck(currentList(), progress);
    cursor = 0;
    revealed = false;
    if (!deck.length) {
      clear(card);
      paintCounts([]);
      card.append(h('p', { text: 'Nothing to show for this filter. Read the questions, or take a practice exam, then come back to the ones you missed.' }));
      return;
    }
    showCard();
  }

  select?.addEventListener('change', () => {
    const url = new URL(location.href);
    url.searchParams.delete('subs');
    url.searchParams.delete('misses');
    if (select.value) url.searchParams.set('sub', select.value);
    else url.searchParams.delete('sub');
    history.replaceState(null, '', url);
    rebuild();
  });

  root.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('select, input, textarea')) return;
    if (!revealed && event.key >= '1' && event.key <= '4') {
      event.preventDefault();
      answer(Number(event.key) - 1);
    } else if (revealed && (event.key === 'n' || event.key === 'N')) {
      event.preventDefault();
      card.querySelector('.button.primary')?.click();
    }
  });

  const initial = selectedSubs();
  if (select && initial.length === 1 && [...select.options].some(option => option.value === initial[0])) select.value = initial[0];
  rebuild();
}
