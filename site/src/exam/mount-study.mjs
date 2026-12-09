import { h, clear } from './dom.mjs';
import { filterQuestions, indexPool, studyBuckets, studyDeck } from './exam.mjs';
import { poolFigure } from './figure-dom.mjs';
import { loadPool } from './load-pool.mjs';
import { loadProgress, recordAnswer, saveProgress } from './progress.mjs';

const MULTI = '__subs';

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
  const base = root.dataset.base || '';
  const card = root.querySelector('[data-card]');
  const counts = root.querySelector('[data-counts]');
  const banner = root.querySelector('[data-banner]');
  const select = root.querySelector('[data-sub]');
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
  const knownSubs = new Set(pool.subelements.map(sub => sub.id));
  let deck = [];
  let cursor = 0;
  let revealed = false;
  const requeued = new Set();

  const missesMode = () => {
    const mode = params().get('misses');
    return mode === 'last' || mode === 'all' ? mode : '';
  };

  const activeSubs = () => selectedSubs().filter(id => knownSubs.has(id));

  function currentList() {
    let questions = list;
    const subs = activeSubs();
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

  function syncSelect() {
    if (!select) return;
    for (const option of [...select.options]) if (option.value === MULTI) option.remove();
    const subs = activeSubs();
    if (subs.length > 1) {
      select.add(new Option(subs.join(', '), MULTI), 0);
      select.value = MULTI;
    } else if (subs.length === 1) select.value = subs[0];
    else select.value = '';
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
    const subs = activeSubs();
    const mode = missesMode();
    if (mode === 'last') banner.textContent = 'Missed on your last practice exam.';
    else if (mode === 'all') banner.textContent = 'Cards you last answered wrong.';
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

  function emptyText() {
    const mode = missesMode();
    if (mode === 'last') {
      const exam = [...progress.exams].reverse().find(item => item.level === pool.id);
      if (!exam) return 'No practice exam yet for this level.';
      if (!exam.missed?.length) return 'Nothing missed on your last practice exam.';
    }
    if (mode === 'all') return 'No missed cards in this filter.';
    return 'Nothing in this filter.';
  }

  function showDone() {
    clear(card);
    const questions = currentList();
    paintCounts(questions);
    card.append(
      h('h2', { text: 'End of this deck' }),
      h('p', { text: 'Next time, unseen cards come first, then the ones you still have wrong.' }),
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
    const fig = poolFigure(question, base);
    if (fig) card.append(fig);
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
      : `Wrong. The answer is ${letter}. ${question.choices[question.answer]}`;
    live.textContent = question.rule ? `${verdict} Rule: ${question.rule}.` : verdict;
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
    syncSelect();
    if (!deck.length) {
      clear(card);
      paintCounts([]);
      const text = emptyText();
      if (counts) counts.textContent = saveError ? `${text} ${saveError}` : text;
      card.append(h('p', { text }));
      return;
    }
    showCard();
  }

  select?.addEventListener('change', () => {
    if (select.value === MULTI) return;
    const url = new URL(location.href);
    url.searchParams.delete('subs');
    url.searchParams.delete('misses');
    if (select.value) url.searchParams.set('sub', select.value);
    else url.searchParams.delete('sub');
    history.replaceState(null, '', url);
    rebuild();
  });

  document.addEventListener('keydown', event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('select, input, textarea')) return;
    if (!revealed && event.key >= '1' && event.key <= '4') {
      event.preventDefault();
      answer(Number(event.key) - 1);
    } else if (revealed && (event.key === 'n' || event.key === 'N')) {
      event.preventDefault();
      card.querySelector('.button.primary')?.click();
    }
  });

  rebuild();
}
