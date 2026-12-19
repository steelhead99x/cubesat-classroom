import { readinessNote, subStats } from './exam.mjs';
import {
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
  if (!stats.total) return '';
  if (!stats.known && !stats.missed) return 'No answers yet.';
  return `${stats.known} last answered right, ${stats.missed} missed, ${stats.unseen} not seen.`;
}

export function mountProgress(catalog) {
  const store = progressStore();
  let progress = store.read();
  const note = document.querySelector('[data-save-note]');
  const showNote = text => { if (note) note.textContent = text; };

  showNote(store.warning);

  const paint = () => {
    for (const node of document.querySelectorAll('[data-level-stats]')) {
      const level = levelById(catalog, node.dataset.levelStats);
      node.textContent = statsLine(subStats(idsFor(level), progress));
    }
    for (const node of document.querySelectorAll('[data-sub-stats]')) {
      const level = levelById(catalog, node.dataset.level);
      node.textContent = statsLine(subStats(idsFor(level, node.dataset.subStats), progress));
    }
    for (const node of document.querySelectorAll('[data-readiness]')) {
      const level = levelById(catalog, node.dataset.readiness);
      node.textContent = level ? readinessNote(progress.exams, level) : '';
    }
    for (const node of document.querySelectorAll('[data-last-exam]')) {
      paintLast(node, levelById(catalog, node.dataset.lastExam), progress);
    }
    for (const box of document.querySelectorAll('[data-plan-day]')) {
      box.checked = progress.plan[box.dataset.planDay] === true;
    }
  };

  paint();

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
      if (!window.confirm('Replace all exam progress on this browser with the selected file?')) return;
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
    document.querySelector('[data-reset-yes]')?.focus();
  });
  document.querySelector('[data-reset-cancel]')?.addEventListener('click', () => {
    confirm?.setAttribute('hidden', '');
    reset?.removeAttribute('hidden');
  });
  document.querySelector('[data-reset-yes]')?.addEventListener('click', () => {
    progress = store.write(emptyProgress(), { replace: true });
    showNote(store.warning || 'Progress erased from this browser.');
    confirm?.setAttribute('hidden', '');
    reset?.removeAttribute('hidden');
    paint();
  });
}

function paintLast(node, level, progress) {
  node.replaceChildren();
  if (!level) return;
  const exam = [...progress.exams].reverse().find(item => item.level === level.id);
  if (!exam) {
    node.append('No practice exam saved for this level yet.');
    return;
  }
  const passed = exam.correct >= level.passing;
  const lead = document.createElement('p');
  lead.textContent = passed
    ? `Last practice exam: ${exam.correct} of ${exam.total}. That met the pass mark of ${level.passing}.`
    : `Last practice exam: ${exam.correct} of ${exam.total}. That was under the pass mark of ${level.passing}.`;
  node.append(lead);
  const table = document.createElement('table');
  table.className = 'breakdown';
  const caption = document.createElement('caption');
  caption.textContent = 'Last practice exam by subelement';
  table.append(caption);
  const head = document.createElement('tr');
  for (const label of ['Subelement', 'Right', 'Total']) {
    const cell = document.createElement('th');
    cell.textContent = label;
    cell.scope = 'col';
    head.append(cell);
  }
  const thead = document.createElement('thead');
  thead.append(head);
  table.append(thead);
  const body = document.createElement('tbody');
  for (const sub of level.subelements) {
    const row = exam.bySub?.[sub.id];
    if (!row) continue;
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = `${sub.id} ${sub.title}`;
    const correct = document.createElement('td');
    correct.textContent = String(row.correct);
    const total = document.createElement('td');
    total.textContent = String(row.total);
    tr.append(name, correct, total);
    body.append(tr);
  }
  table.append(body);
  node.append(table);
  if (exam.missed?.length) {
    const link = document.createElement('a');
    link.href = `study/?misses=last`;
    link.textContent = `Study the ${exam.missed.length} you missed`;
    node.append(link);
  }
}
