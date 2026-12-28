/** Small DOM helper. Text is assigned with textContent, not HTML. */
export function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node.setAttribute(key, String(value));
  }
  for (const child of children) if (child != null) node.append(child);
  return node;
}

export function clear(node) {
  node.replaceChildren();
}

export function showPoolError(root) {
  // Browsers can cache a failed dynamic import until a full reload.
  const retry = h('button', { type: 'button', class: 'button primary', text: 'Try again' });
  retry.addEventListener('click', () => location.reload());
  root.replaceChildren(
    h('p', { role: 'alert', text: 'The questions did not load. Check your connection and try again.' }),
    h('div', { class: 'split' }, [retry]),
  );
}

// Live results and saved scores use identical topic labels and totals.
// Old backups can have a score without any per-topic data.
export function appendBreakdown(parent, level, score) {
  const body = h('tbody');
  for (const sub of level.subelements) {
    const row = score.bySub?.[sub.id];
    if (!row?.total) continue;
    body.append(h('tr', {}, [
      h('th', { scope: 'row', text: `${sub.id} ${sub.title}` }),
      h('td', { text: row.correct }),
      h('td', { text: row.total }),
    ]));
  }
  if (!body.rows.length) return;
  const headers = ['Topic', 'Right', 'Total'].map(text => h('th', { scope: 'col', text }));
  parent.append(h('table', { class: 'breakdown' }, [
    h('caption', { text: 'Score by topic' }),
    h('thead', {}, [h('tr', {}, headers)]),
    body,
  ]));
}
