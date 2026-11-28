// Lookups over the build-time index. No network access: everything here reads the JSON
// that scripts/build-index.mjs wrote from the published site.
import { InputError, cleanId, cleanQuery } from './safety.mjs';

export const LEVELS = /** @type {const} */ (['beginner', 'intermediate', 'professional']);
export const LEVEL_NOTES = {
  beginner: 'Beginner: 13 and up and new to satellites. Short sentences, everyday words, one step at a time.',
  intermediate: 'Intermediate: middle and high school. Units, timing, sequence numbers and simple calculations.',
  professional: 'Professional: advanced students, mentors and engineers. MoQ tracks, the Rust source, test plans and evidence.',
};

const STOP = new Set('a an and are as at be by can do does for from how i in is it me of on or so that the this to was what when where which who why will with you your about tell explain'.split(' '));

/** Lower-case word stems, accents removed. */
export function tokens(text) {
  return String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter(t => t && !STOP.has(t)).map(stem);
}
function stem(t) {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 3 && t.endsWith('es') && !t.endsWith('ses')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

/**
 * Wraps the index with a BM25 search over pages. Built once per isolate.
 * @param {any} index
 */
export function createLibrary(index) {
  const docs = index.pages.map(page => {
    /** @type {Array<[string[], number]>} */
    const fields = [
      [tokens(page.title), 4],
      [tokens(page.description), 2],
      [tokens(page.headings.join(' ')), 2],
      [tokens(page.text), 1],
    ];
    /** @type {Map<string, number>} */
    const tf = new Map();
    let len = 0;
    for (const [list, weight] of fields) {
      for (const t of list) tf.set(t, (tf.get(t) ?? 0) + Number(weight));
      len += list.length * Number(weight);
    }
    return { page, tf, len };
  });
  const avg = docs.reduce((s, d) => s + d.len, 0) / Math.max(1, docs.length);
  /** @type {Map<string, number>} */
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const byPath = new Map(index.pages.map(p => [p.path, p]));

  /** @param {string} query @param {{kind?: string, limit?: number}} [opts] */
  function search(query, opts = {}) {
    const q = [...new Set(tokens(cleanQuery(query)))];
    if (!q.length) return [];
    const k1 = 1.2, b = 0.75, n = docs.length;
    const scored = [];
    for (const d of docs) {
      if (opts.kind && opts.kind !== 'all' && d.page.kind !== opts.kind) continue;
      let score = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        const idf = Math.log(1 + (n - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
        score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / avg));
      }
      if (score > 0) scored.push({ page: d.page, score });
    }
    scored.sort((x, y) => y.score - x.score || x.page.path.localeCompare(y.page.path));
    return scored.slice(0, Math.min(10, Math.max(1, opts.limit ?? 5))).map(({ page, score }) => ({
      path: page.path, url: page.url, title: page.title, kind: page.kind, description: page.description,
      snippet: snippet(page.text, q), score: Math.round(score * 100) / 100,
    }));
  }

  /** Accepts "/wiki/cubesat/", "wiki/cubesat" or "https://cubesatclass.org/wiki/cubesat/". Never fetches. */
  function page(pathOrUrl) {
    if (typeof pathOrUrl !== 'string' || !pathOrUrl.trim() || pathOrUrl.length > 300) throw new InputError('Give a cubesatclass.org page path, like "/wiki/cubesat/".');
    let path = pathOrUrl.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(path)) {
      let url;
      try { url = new URL(path); } catch { throw new InputError('That is not a valid address.'); }
      if (url.protocol !== 'https:' || !/^(www\.)?cubesatclass\.org$/i.test(url.hostname)) {
        throw new InputError('Only cubesatclass.org pages are available. This server never opens other websites.');
      }
      path = url.pathname;
    }
    path = path.split(/[?#]/)[0];
    if (!path.startsWith('/')) path = '/' + path;
    if (!path.endsWith('/')) path += '/';
    if (path.includes('..') || !/^\/[a-z0-9/_-]*$/i.test(path)) throw new InputError('Give a cubesatclass.org page path, like "/wiki/cubesat/".');
    const found = byPath.get(path.toLowerCase());
    if (!found) throw new InputError(`No published page at ${path}. Use search_docs to find one.`);
    return found;
  }

  function quest(id) {
    const q = index.quests.find(x => x.id === cleanId(id));
    if (!q) throw new InputError(`No quest "${id}". Use list_quests to see them.`);
    return q;
  }

  function level(value) {
    const l = String(value ?? 'beginner').toLowerCase();
    if (!LEVELS.includes(/** @type {any} */ (l))) throw new InputError('Level must be beginner, intermediate or professional.');
    return /** @type {'beginner'|'intermediate'|'professional'} */ (l);
  }

  /** Best glossary match by slug, term, alias, then search. */
  function term(value) {
    const q = cleanQuery(value).toLowerCase();
    const norm = (/** @type {string} */ s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const nq = norm(q);
    return index.glossary.find(g => g.slug === q || norm(g.term) === nq || norm(g.term.replace(/\s*\(.*\)$/, '')) === nq)
      ?? index.glossary.find(g => g.aliases.some(a => norm(a) === nq))
      ?? index.glossary.find(g => norm(g.term).startsWith(nq) && nq.length >= 3)
      ?? (() => {
        const hit = search(q, { kind: 'glossary', limit: 1 })[0];
        return hit ? index.glossary.find(g => g.path === hit.path) : undefined;
      })();
  }

  function explanation(value) {
    const q = new Set(tokens(cleanQuery(value)));
    let best = null, bestScore = 0;
    for (const e of index.explanations) {
      const words = tokens(e.question + ' ' + e.id.replace(/-/g, ' '));
      const score = words.filter(w => q.has(w)).length / Math.max(1, words.length);
      if (score > bestScore) { best = e; bestScore = score; }
    }
    return bestScore >= 0.5 ? best : null;
  }

  function game(id) {
    const key = cleanId(id);
    const g = index.games.find(x => x.id === key || x.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === key);
    if (!g) throw new InputError(`No game "${id}". Call game_info with no id to list them.`);
    return g;
  }

  return { index, search, page, quest, level, term, explanation, game, pages: index.pages };
}

function snippet(text, q) {
  const flat = text.replace(/\s+/g, ' ');
  const lower = flat.toLowerCase();
  let at = -1;
  for (const t of q) { const i = lower.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at - 80);
  const s = flat.slice(start, start + 260).trim();
  return (start > 0 ? '…' : '') + s + (start + 260 < flat.length ? '…' : '');
}
