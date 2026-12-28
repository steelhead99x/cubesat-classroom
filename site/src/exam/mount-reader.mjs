// Keep every question available to links, browser find and readers without JS.
export function mountReader() {
  const search = document.querySelector('.pool-search');
  const input = search.querySelector('input');
  const clear = search.querySelector('button');
  const count = search.querySelector('[role=status]');
  const jump = document.querySelector('.jump-to');
  const topics = document.querySelectorAll('.pool-topic');
  const groups = [...document.querySelectorAll('details.group')].map(group => ({
    group,
    count: group.querySelector('summary span'),
    rows: [...group.querySelectorAll('.read-q')].map(row => ({
      row,
      // Exclude the UI label "Correct" printed before every right choice.
      text: Array.from(row.querySelectorAll('p, li'), el =>
        el.querySelector('strong') ? el.lastChild.textContent : el.textContent
      ).join(' ').toLowerCase(),
    })),
  }));
  let filtering = false;

  function apply() {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const active = words.length > 0;
    let matches = 0;
    for (const item of groups) {
      const { group, rows } = item;
      if (active && !filtering) item.wasOpen = group.open;
      let shown = 0;
      for (const { row, text } of rows) {
        row.hidden = !words.every(word => text.includes(word));
        if (!row.hidden) shown++;
      }
      matches += shown;
      group.hidden = !shown;
      item.count.textContent = active ? `(${shown} of ${rows.length})` : `(${rows.length})`;
      if (active) group.open = shown > 0;
      else if (filtering) group.open = item.wasOpen;
    }
    for (const topic of topics) topic.hidden = !topic.querySelector('.group:not([hidden])');
    jump.hidden = active;
    clear.hidden = !input.value;
    filtering = active;
    count.textContent = !active ? '' : !matches ? 'No questions match. Try a different word or ID.'
      : matches === 1 ? '1 matching question' : `${matches} matching questions`;
  }

  function showTarget() {
    const target = document.getElementById(location.hash.slice(1));
    const group = target?.closest('details.group');
    if (!target?.closest('.pool-topic')) return;
    if (filtering) {
      input.value = '';
      apply();
    }
    if (group) group.open = true;
    target.scrollIntoView({ behavior: 'instant' });
  }

  clear.addEventListener('click', () => {
    input.value = '';
    apply();
    input.focus();
  });
  input.addEventListener('input', apply);
  window.addEventListener('hashchange', showTarget);
  search.hidden = false;
  apply();
  showTarget();
}
