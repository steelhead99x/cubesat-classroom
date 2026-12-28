import { appendBreakdown } from './dom.mjs';
import { readinessNote, subStats } from './exam.mjs';
import {
  STORAGE_KEY,
  emptyProgress,
  progressStore,
  parseProgress,
  MAX_IMPORT_CHARS,
  setPlanDay,
} from './progress.mjs';

function levelById(catalog, id) {
  return catalog.levels.find(level => level.id === id);
}

function idsFor(level, subId) {
  if (!level) return [];
  if (!subId) return level.subelements.flatMap(sub => sub.groups.flatMap(group => group.ids));
  const sub = level.subelements.find(item => item.id === subId);
  return sub ? sub.groups.flatMap(group => group.ids) : [];
}

function statsLine(stats) {
  const tried = stats.known + stats.missed;
  if (!tried) return '';
  return `Flashcards tried: ${tried} of ${stats.total} · ${stats.missed} to review`;
}

export function mountProgress(catalog) {
  const store = progressStore();
  let progress = store.read();
  const note = document.querySelector('[data-save-note]');
  const showNote = text => { if (note) note.textContent = text; };

  document.querySelector('[data-exam-progress]')?.removeAttribute('hidden');
  showNote(store.warning);

  const paint = () => {
    for (const node of document.querySelectorAll('[data-level-stats]')) {
      const level = levelById(catalog, node.dataset.levelStats);
      node.textContent = statsLine(subStats(idsFor(level), progress));
    }
    for (const node of document.querySelectorAll('[data-score]')) {
      const last = progress.exams.findLast(exam => exam.level === node.dataset.score);
      node.textContent = last ? `Last exam: ${last.correct} of ${last.total} correct` : '';
    }
    for (const node of document.querySelectorAll('[data-draft]')) {
      const level = levelById(catalog, node.dataset.draft);
      const draft = progress.drafts[level.id];
      const resume = draft?.ids.length === level.examQuestions;
      node.textContent = resume ? `In progress: ${Object.keys(draft.answers).length} of ${draft.ids.length} answered` : '';
      const label = document.querySelector(`[data-exam-label="${level.id}"]`);
      if (label) label.textContent = resume ? 'Resume exam' : 'Practice exam';
    }
    for (const node of document.querySelectorAll('[data-sub-stats]')) {
      const level = levelById(catalog, node.dataset.level);
      node.textContent = statsLine(subStats(idsFor(level, node.dataset.subStats), progress));
    }
    for (const node of document.querySelectorAll('[data-readiness]')) {
      const level = levelById(catalog, node.dataset.readiness);
      node.textContent = progress.exams.filter(exam => exam.level === level?.id).length > 1
        ? readinessNote(progress.exams, level) : '';
    }
    for (const node of document.querySelectorAll('[data-last-exam]')) {
      paintLast(node, levelById(catalog, node.dataset.lastExam), progress);
    }
    const days = document.querySelectorAll('[data-plan-day]');
    for (const box of days) {
      box.closest('label').hidden = false;
      box.checked = progress.plan[box.dataset.planDay] === true;
    }
    for (const link of document.querySelectorAll('[data-day-link]')) {
      const id = link.dataset.dayLink;
      const done = progress.plan[id] === true;
      link.textContent = `Day ${id}${done ? ' ✓' : ''}`;
      link.setAttribute('aria-label', `Day ${id}${done ? ', complete' : ''}`);
    }
    const count = document.querySelector('[data-plan-count]');
    if (count) count.textContent = `${Object.keys(progress.plan).length} of ${days.length} days complete`;
  };

  paint();

  const refresh = () => {
    progress = store.read();
    showNote(store.warning);
    paint();
  };
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh();
  });
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) refresh();
  });

  for (const box of document.querySelectorAll('[data-plan-day]')) {
    box.addEventListener('change', () => {
      progress = store.write(setPlanDay(store.read(), box.dataset.planDay, box.checked));
      showNote(store.warning);
      paint();
    });
  }

  document.querySelector('[data-export]')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.read(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cubesat-exam-prep.json';
    link.click();
    URL.revokeObjectURL(url);
  });

  const file = document.querySelector('[data-import]');
  file?.addEventListener('change', async () => {
    const picked = file.files?.[0];
    file.value = '';
    if (!picked) return;
    try {
      if (picked.size > MAX_IMPORT_CHARS) throw new Error('That file is too large to import.');
      const imported = parseProgress(await picked.text());
      const summary = [
        `${Object.keys(imported.questions).length} flashcard records`,
        `${imported.exams.length} completed exams`,
        `${Object.keys(imported.drafts).length} unfinished exams`,
        `${Object.keys(imported.plan).length} days checked`,
      ].join(', ');
      if (!window.confirm(`Replace all exam progress in this browser? The file contains ${summary}.`)) return;
      closeReset();
      progress = store.write(imported, { replace: true });
      showNote(store.warning || 'Imported. This browser now uses that file.');
      paint();
    } catch (error) {
      showNote(error instanceof Error ? error.message : 'That file is not exam progress.');
    }
  });

  const reset = document.querySelector('[data-reset]');
  const confirm = document.querySelector('[data-reset-confirm]');
  reset?.addEventListener('click', () => {
    confirm?.removeAttribute('hidden');
    reset.setAttribute('hidden', '');
    document.querySelector('[data-reset-cancel]')?.focus();
  });
  function closeReset() {
    if (!confirm || confirm.hidden) return;
    confirm.hidden = true;
    reset.hidden = false;
    reset.focus();
  }
  confirm?.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeReset();
  });
  document.querySelector('[data-reset-cancel]')?.addEventListener('click', closeReset);
  document.querySelector('[data-reset-yes]')?.addEventListener('click', () => {
    progress = store.write(emptyProgress(), { replace: true });
    showNote(store.warning || 'Progress erased from this browser.');
    closeReset();
    paint();
  });
}

function paintLast(node, level, progress) {
  node.replaceChildren();
  if (!level) return;
  const exam = progress.exams.findLast(item => item.level === level.id);
  if (!exam) {
    node.parentElement.hidden = true;
    return;
  }
  node.parentElement.hidden = false;
  const passed = exam.correct >= level.passing;
  const lead = document.createElement('p');
  lead.textContent = passed
    ? `${exam.correct} of ${exam.total}. That met the pass mark of ${level.passing}.`
    : `${exam.correct} of ${exam.total}. That was under the pass mark of ${level.passing}.`;
  node.append(lead);
  appendBreakdown(node, level, exam);
  if (exam.missed?.length) {
    const link = document.createElement('a');
    link.href = `study/?misses=last`;
    link.textContent = `Study the ${exam.missed.length} you missed`;
    node.append(link);
  }
}
