import { h, clear, showPoolError } from './dom.mjs';
import { LETTERS, filterQuestions, indexPool, studyBuckets, studyDeck } from './exam.mjs';
import { poolFigure } from './figure-dom.mjs';
import { loadPool } from './load-pool.mjs';
import { progressStore, recordAnswer } from './progress.mjs';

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
  const modeSelect = root.querySelector('[data-mode]');
  const help = root.querySelector('[data-study-help]');
  const select = root.querySelector('[data-sub]');
  const store = progressStore();
  let progress;
  let pool;
  try {
    pool = await loadPool(level);
  } catch {
    showPoolError(root);
    return;
  }
  const { list } = indexPool(pool);
  const knownSubs = new Set(pool.subelements.map(sub => sub.id));
  let deck = [];
  let initialCards = [];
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
      questions = questions.filter(question => progress.questions[question.id]?.last === 'wrong');
    }
    return questions;
  }

  function syncSelect() {
    modeSelect.disabled = false;
    select.disabled = false;
    modeSelect.value = missesMode();
    for (const option of [...select.options]) if (option.value === MULTI) option.remove();
    const subs = activeSubs();
    if (subs.length > 1) {
      select.add(new Option(subs.join(', '), MULTI), 0);
      select.value = MULTI;
    } else if (subs.length === 1) select.value = subs[0];
    else select.value = '';
  }

  function paintCounts() {
    // Count each card once, even after a miss adds a retry to the queue.
    const buckets = studyBuckets(initialCards, progress);
    const line = `${buckets.unseen.length} new · ${buckets.missed.length} missed · ${buckets.known.length} correct last time`;
    counts.textContent = store.warning ? `${line} ${store.warning}` : line;
    help.hidden = false;
    if (store.warning) help.textContent = 'On a card, use keys 1–4 to answer and N to continue.';
  }

  function emptyText() {
    const mode = missesMode();
    if (mode === 'last') {
      const exam = [...progress.exams].reverse().find(item => item.level === pool.id);
      if (!exam) return 'No practice exam yet for this level.';
      if (exam.correct === exam.total) return 'Nothing missed on your last practice exam.';
      if (!exam.missed?.length) return 'Your last saved score has no list of missed questions.';
    }
    if (mode === 'all') return 'No missed cards in this filter.';
    return 'No cards match this topic and review setting.';
  }

  function showAllButton() {
    const all = h('button', { type: 'button', class: 'button primary', text: 'Study all cards' });
    all.addEventListener('click', () => {
      select.value = '';
      modeSelect.value = '';
      changeFilters(true);
    });
    return all;
  }

  function showDone() {
    clear(card);
    paintCounts();
    help.hidden = true;
    const cleared = missesMode() === 'all' && !currentList().length;
    const heading = h('h2', { tabindex: '-1', text: cleared ? 'No missed cards left in this set' : 'End of this deck' });
    const actions = h('div', { class: 'split' });
    if (cleared) actions.append(showAllButton());
    else {
      const again = h('button', {
        type: 'button', class: 'button primary',
        text: missesMode() === 'all' ? 'Try the remaining misses' : 'Study this deck again',
      });
      again.addEventListener('click', () => rebuild(true));
      actions.append(again);
    }
    card.append(heading, actions);
    heading.focus();
  }

  function showCard(focus = false) {
    const question = deck[cursor];
    if (!question) { showDone(); return; }
    clear(card);
    paintCounts();
    const heading = h('h2', { id: 'study-question', tabindex: '-1', 'aria-describedby': 'study-position', text: question.prompt });
    const meta = h('p', {
      id: 'study-position', class: 'q-meta',
      text: `Card ${cursor + 1} of ${deck.length} · ${question.id} · ${question.subelementTitle}`,
    });
    const choices = h('div', { class: 'choices', role: 'group', 'aria-labelledby': 'study-question' });
    question.choices.forEach((choice, index) => {
      const button = h('button', { type: 'button', class: 'choice' });
      button.append(h('span', { class: 'letter', text: LETTERS[index] }), h('span', { text: choice }));
      button.addEventListener('click', () => answer(index));
      choices.append(button);
    });
    card.append(meta, heading);
    const fig = poolFigure(question, base);
    if (fig) card.append(fig);
    card.append(choices);
    const live = h('p', { class: 'verdict', id: 'study-feedback', 'aria-live': 'polite' });
    card.append(live);
    if (focus) heading.focus();
  }

  function answer(index) {
    if (revealed) return;
    const question = deck[cursor];
    if (!question) return;
    revealed = true;
    const right = index === question.answer;
    progress = store.write(recordAnswer(store.read(), question.id, right));
    const buttons = card.querySelectorAll('.choice');
    buttons.forEach((button, i) => {
      button.disabled = true;
      if (i === question.answer) {
        button.classList.add('is-right');
        button.append(h('span', { class: 'mark', text: 'Correct' }));
      } else if (i === index) {
        button.classList.add('is-wrong');
        button.append(h('span', { class: 'mark', text: 'Your pick' }));
      }
    });
    const live = card.querySelector('.verdict');
    const letter = LETTERS[question.answer];
    const verdict = right
      ? `Correct. ${letter}. ${question.choices[question.answer]}`
      : `The answer is ${letter}. ${question.choices[question.answer]}`;
    live.textContent = /[.!?]$/.test(verdict) ? verdict : `${verdict}.`;
    if (question.rule) live.append(` See ${question.rule}.`);
    if (!right && !requeued.has(question.id)) {
      requeued.add(question.id);
      deck.push(question);
      live.append(' You’ll see this card again.');
    }
    const next = h('button', { type: 'button', class: 'button primary', 'aria-describedby': 'study-feedback', text: cursor + 1 < deck.length ? 'Next card' : 'Finish' });
    next.addEventListener('click', () => {
      cursor += 1;
      revealed = false;
      showCard(true);
    });
    card.append(next);
    next.focus();
    paintCounts();
  }

  function rebuild(focus = false) {
    progress = store.read();
    requeued.clear();
    initialCards = currentList();
    deck = studyDeck(initialCards, progress);
    cursor = 0;
    revealed = false;
    syncSelect();
    if (!deck.length) {
      const text = emptyText();
      counts.textContent = store.warning ? `${text} ${store.warning}` : text;
      help.hidden = true;
      card.replaceChildren(h('div', { class: 'split' }, [showAllButton()]));
      if (focus) card.querySelector('button').focus();
      return;
    }
    showCard(focus);
  }

  function changeFilters(focus = false) {
    const url = new URL(location.href);
    if (select.value !== MULTI) {
      url.searchParams.delete('subs');
      if (select.value) url.searchParams.set('sub', select.value);
      else url.searchParams.delete('sub');
    }
    if (modeSelect.value) url.searchParams.set('misses', modeSelect.value);
    else url.searchParams.delete('misses');
    history.replaceState(null, '', url);
    rebuild(focus);
  }

  select.addEventListener('change', () => changeFilters());
  modeSelect.addEventListener('change', () => changeFilters());

  card.addEventListener('keydown', event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (!revealed && /^[1-4]$/.test(event.key)) {
      event.preventDefault();
      answer(Number(event.key) - 1);
    } else if (revealed && (event.key === 'n' || event.key === 'N')) {
      event.preventDefault();
      card.querySelector('.button.primary')?.click();
    }
  });

  rebuild();
}
