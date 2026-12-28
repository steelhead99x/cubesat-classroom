// Site menu: the narrow-screen Menu button and the desktop "More" list.
// Loaded as a file (no inline script) so the CSP can keep script-src 'self'.
const NARROW = '(max-width: 56rem)';

export function initSiteNav() {
  for (const header of document.querySelectorAll<HTMLElement>('[data-site-header]')) {
    if (header.dataset.js) continue;
    header.dataset.js = 'true';
    const toggle = header.querySelector<HTMLButtonElement>('[data-menu-toggle]')!;
    const panel = header.querySelector<HTMLElement>('[data-menu-panel]')!;
    const narrow = matchMedia(NARROW);
    toggle.hidden = false;

    const firstLink = panel.querySelector('a');
    const setMenu = (open: boolean, focusBack = false) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('span:last-child')!.textContent = open ? 'Close' : 'Menu';
      if (open) panel.dataset.open = 'true'; else delete panel.dataset.open;
      if (open) firstLink?.focus();
      else if (focusBack) toggle.focus();
    };
    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));

    // "More" dropdowns on wide screens.
    const drops = [...header.querySelectorAll<HTMLElement>('[data-dropdown]')];
    const setDrop = (dd: HTMLElement, open: boolean, focusBack = false) => {
      const b = dd.querySelector<HTMLButtonElement>('.dd-toggle')!;
      b.setAttribute('aria-expanded', String(open));
      if (open) dd.dataset.open = 'true'; else delete dd.dataset.open;
      if (focusBack) b.focus();
    };
    for (const dd of drops) {
      const b = dd.querySelector<HTMLButtonElement>('.dd-toggle')!;
      b.addEventListener('click', () => setDrop(dd, !dd.dataset.open));
      b.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setDrop(dd, true); dd.querySelector<HTMLElement>('.dd-menu a')?.focus(); }
      });
      dd.addEventListener('focusout', e => { if (!dd.contains(e.relatedTarget as Node)) setDrop(dd, false); });
      dd.addEventListener('keydown', e => {
        const items = [...dd.querySelectorAll<HTMLElement>('.dd-menu a')];
        const i = items.indexOf(document.activeElement as HTMLElement);
        if (i < 0) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
        if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
        if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      });
    }
    // CSS can hide a focused link before the media query fires. Handle either
    // event first, moving focus only if its control disappeared.
    let wasNarrow = narrow.matches;
    const resize = (active: Element | null) => {
      if (wasNarrow === narrow.matches) return;
      wasNarrow = narrow.matches;
      const inDrop = drops.find(dd => dd.contains(active));
      setMenu(false);
      for (const dd of drops) setDrop(dd, false);
      if (narrow.matches && panel.contains(active)) toggle.focus();
      else if (!narrow.matches && inDrop) inDrop.querySelector<HTMLButtonElement>('.dd-toggle')?.focus();
      else if (!narrow.matches && (active === toggle || active?.matches('.quick'))) firstLink?.focus();
    };
    narrow.addEventListener('change', () => resize(document.activeElement));
    header.addEventListener('focusout', e => {
      if (!e.relatedTarget && e.target instanceof Element) resize(e.target);
    });
    // The navigation expands in the page. Let Tab continue into the content.
    document.addEventListener('focusin', e => {
      if (panel.dataset.open && !header.contains(e.target as Node)) setMenu(false);
    });
    document.addEventListener('click', e => {
      for (const dd of drops) if (dd.dataset.open && !dd.contains(e.target as Node)) setDrop(dd, false);
      if (panel.dataset.open && !header.contains(e.target as Node)) setMenu(false);
    });

    header.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const dd = drops.find(d => d.dataset.open);
        if (dd) { setDrop(dd, false, true); return; }
        if (panel.dataset.open) { e.preventDefault(); setMenu(false, true); }
        return;
      }
    });
    // Same-page links (#demo, #labs) close the menu.
    panel.addEventListener('click', e => { if ((e.target as Element).closest('a')) { setMenu(false); for (const dd of drops) setDrop(dd, false); } });
  }
}
