// Phone fit check, run inside the page (Playwright page.evaluate). Scope: the element matching
// `rootSel` (a game's .play-shell, or main for a content page). Returns plain data; the test decides.
(rootSel) => {
  const root = document.querySelector(rootSel) || document.body;
  const vw = innerWidth, vh = innerHeight;
  const shown = (el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width <= 1 || r.height <= 1 || cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) return false;
    return !el.closest('[hidden], [aria-hidden="true"], .sr-only');
  };
  const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
  const out = { vw, vh, overflowX: document.documentElement.scrollWidth - vw, covered: [], truncated: [], innerScroll: [], noReason: [], small: [], tiny: [] };
  // Nothing sits over the game stage.
  const stage = root.querySelector('.stage');
  if (stage && shown(stage)) {
    const s = stage.getBoundingClientRect();
    for (const el of stage.querySelectorAll('.overlay, [data-overlay], [role="dialog"], .card')) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      const area = Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, s.left)) * Math.max(0, Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top));
      if (area > 0.05 * s.width * s.height) out.covered.push(name(el));
    }
    out.stageHeight = Math.round(s.height);
  }
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (ownText) {
      if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) out.truncated.push(name(el));
      else if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1) out.truncated.push(name(el));
      const fs = parseFloat(cs.fontSize);
      if (fs < 12 && !el.closest('svg, canvas')) out.tiny.push(`${name(el)} ${fs}px`);
    }
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) out.innerScroll.push(name(el));
    if (el.matches('a[href], button, select, input:not([type=hidden]), summary, [role="button"]')) {
      const r = el.getBoundingClientRect();
      const inlineLink = el.tagName === 'A' && cs.display === 'inline' && (el.parentElement?.textContent || '').trim().length > (el.textContent || '').trim().length + 3;
      // A check box or radio inside a 44px label is tapped through its label; a range needs 24px of height.
      const viaLabel = el.matches('input[type=checkbox], input[type=radio]') && el.closest('label') && el.closest('label').getBoundingClientRect().height >= 43.5;
      const range = el.matches('input[type=range]') && r.height >= 24 && r.width >= 44;
      if (!inlineLink && !viaLabel && !range && (r.width < 43.5 || r.height < 43.5)) out.small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (el.matches('button:disabled, [aria-disabled="true"], option:disabled')) {
      const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      const described = ids.some(id => { const t = document.getElementById(id); return t && shown(t) && t.textContent.trim().length > 3; });
      if (!described && !/locked|wait|need|after|first|until|launched/i.test(`${el.textContent} ${el.getAttribute('aria-label') || ''} ${el.title || ''}`)) out.noReason.push(name(el));
    }
  }
  // A closed select shows only its chosen option: that text must fit inside the box.
  const ctx = document.createElement('canvas').getContext('2d');
  for (const sel of root.querySelectorAll('select')) {
    if (!shown(sel)) continue;
    const cs = getComputedStyle(sel);
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const text = (sel.selectedOptions[0]?.textContent || '').trim();
    const room = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (cs.appearance === 'none' ? 0 : 20);
    if (ctx.measureText(text).width > room + 1) out.truncated.push(`${name(sel)} select`);
  }
  out.viewportFitCover = /viewport-fit=cover/.test(document.querySelector('meta[name=viewport]')?.content || '');
  const rb = root.getBoundingClientRect();
  out.rootBottom = Math.round(rb.bottom + scrollY);
  out.fits = rb.bottom + scrollY <= vh + 1;
  out.cls = window.__cls ?? null;
  return out;
}
