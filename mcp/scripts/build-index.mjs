// Builds generated/index.json, the only content the MCP server can return.
//
// Everything comes from the published site build (site/dist) and the Astro content it was
// built from. A page that is not in site/dist is not indexed, so drafts and repository-only
// files never reach the server. The server never fetches a URL at run time.
//
// Run `npm ci && npm run build` in site/ first, then `npm run index` here.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseHtml } from 'node-html-parser';
import { parse as parseYaml } from 'yaml';
import { cleanText } from '../src/safety.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..', '..', 'site');
const dist = process.env.SITE_DIST ?? join(site, 'dist');
const out = join(here, '..', 'generated', 'index.json');
const ORIGIN = 'https://cubesatclass.org';
const MAX_PAGE_CHARS = 40_000;
const LEVELS = ['beginner', 'intermediate', 'professional'];

if (!existsSync(join(dist, 'index.html')) || !existsSync(join(dist, 'sitemap.xml'))) {
  console.error(`No site build at ${dist}. Run \`npm ci && npm run build\` in site/ first.`);
  process.exit(1);
}

// ---- Pages: every path in the published sitemap, read from the built HTML. ----
const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => {
  const url = new URL(m[1]);
  if (url.origin !== ORIGIN) throw new Error(`sitemap lists a non-cubesatclass.org URL: ${m[1]}`);
  return url.pathname;
});
// Pages in the build but missing from the sitemap are still published; add them so the
// index matches what visitors can open. Skip the 404 page.
for (const file of walk(dist)) {
  if (!file.endsWith('index.html')) continue;
  const path = '/' + relative(dist, dirname(file)).split('\\').join('/');
  const clean = path === '/.' || path === '/' ? '/' : path + '/';
  if (!paths.includes(clean)) paths.push(clean);
}

const DROP = new Set(['script', 'style', 'svg', 'noscript', 'template', 'nav', 'header', 'footer', 'canvas', 'iframe', 'button', 'input', 'select', 'textarea', 'form', 'dialog', 'video', 'audio', 'picture', 'img']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'aside', 'main', 'figure', 'figcaption', 'blockquote', 'dl', 'ul', 'ol', 'table', 'tr', 'details', 'summary', 'pre', 'hr', 'br']);

function toMarkdown(node, links, pageUrl) {
  let s = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) { s += child.text.replace(/\s+/g, ' '); continue; }
    if (child.nodeType !== 1) continue;
    const tag = child.rawTagName?.toLowerCase();
    if (!tag || DROP.has(tag)) continue;
    if (child.getAttribute('aria-hidden') === 'true' || child.hasAttribute('hidden')) continue;
    const cls = child.getAttribute('class') ?? '';
    if (/\bsr-only\b/.test(cls) && tag === 'span') continue;
    const inner = toMarkdown(child, links, pageUrl);
    if (/^h[1-6]$/.test(tag)) s += `\n\n${'#'.repeat(Number(tag[1]))} ${inner.trim()}\n\n`;
    else if (tag === 'li') s += `\n- ${inner.trim()}`;
    else if (tag === 'dt') s += `\n\n**${inner.trim()}**`;
    else if (tag === 'dd') s += `\n${inner.trim()}`;
    else if (tag === 'td' || tag === 'th') s += ` ${inner.trim()} |`;
    else if (tag === 'tr') s += `\n|${inner}`;
    else if (tag === 'strong' || tag === 'b') s += inner.trim() ? `**${inner.trim()}** ` : '';
    else if (tag === 'code') s += '`' + inner.trim() + '`';
    else if (tag === 'a') {
      const href = absolute(child.getAttribute('href'), pageUrl);
      if (href && inner.trim()) links.push({ text: inner.trim().slice(0, 120), href });
      s += ` ${inner} `;
    } else if (BLOCK.has(tag)) s += `\n${inner}\n`;
    else s += inner;
  }
  return s;
}

function absolute(href, base) {
  if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) return null;
  try { return new URL(href, base).href; } catch { return null; }
}

function tidy(md) {
  return md.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n').replace(/^(- )\s*$/gm, '').trim();
}

function kindOf(path) {
  if (path === '/') return 'home';
  const first = path.split('/')[1];
  return { quests: 'quest', wiki: 'glossary', games: 'game', hub: 'hub', rockoon: 'workbook' }[first] ?? 'page';
}

const pages = [];
for (const path of paths) {
  const file = join(dist, path, 'index.html');
  if (!existsSync(file)) throw new Error(`sitemap path has no built page: ${path}`);
  const root = parseHtml(readFileSync(file, 'utf8'), { comment: false, blockTextElements: { script: false, style: false, pre: true } });
  const main = /** @type {any} */ (root.querySelector('main') ?? root.querySelector('body'));
  const links = [];
  const text = cleanText(tidy(toMarkdown(main, links, ORIGIN + path))).slice(0, MAX_PAGE_CHARS);
  const title = cleanText(root.querySelector('title')?.text ?? path).replace(/\s*\|\s*CubeSat Classroom$/, '');
  const description = cleanText(root.querySelector('meta[name="description"]')?.getAttribute('content') ?? '');
  const headings = main.querySelectorAll('h1, h2, h3').map(h => cleanText(h.text).trim()).filter(Boolean).slice(0, 40);
  const seen = new Set();
  const siteLinks = links.filter(l => l.href.startsWith(ORIGIN + '/') && !seen.has(l.href) && seen.add(l.href)).slice(0, 60);
  pages.push({ path, url: ORIGIN + path, kind: kindOf(path), title, description, headings, text, links: siteLinks });
}
pages.sort((a, b) => a.path.localeCompare(b.path));
const published = new Set(pages.map(p => p.path));

// ---- Quests and their three lesson levels, from the Astro content collection. ----
function frontmatter(file) {
  const raw = readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`no frontmatter in ${file}`);
  return { data: parseYaml(m[1]), body: m[2] };
}
const answers = await import(pathToFileURL(join(site, 'src', 'guide', 'answers.mjs')).href);
const questDir = join(site, 'src', 'content', 'quests');
const quests = [];
for (const name of readdirSync(questDir).filter(f => f.endsWith('.md')).sort()) {
  const id = name.slice(0, -3);
  const path = `/quests/${id}/`;
  if (!published.has(path)) continue;
  const { data } = frontmatter(join(questDir, name));
  const levels = {};
  for (const level of LEVELS) {
    const l = data[level];
    levels[level] = {
      steps: l.steps.map(stripMd),
      check: stripMd(l.check),
      discuss: stripMd(l.discuss),
      hint: stripMd(answers.byQuest?.[id]?.hint?.[level] ?? ''),
      why: stripMd(answers.byQuest?.[id]?.why?.[level] ?? ''),
    };
  }
  const tool = data.tool ? { name: data.tool.name, url: absolute(data.tool.href, ORIGIN + path), note: stripMd(data.tool.note) } : null;
  quests.push({ id, path, url: ORIGIN + path, title: data.title, patch: data.patch, order: data.order, summary: stripMd(data.summary), minutes: data.minutes, skill: data.skill, tool, levels });
}
quests.sort((a, b) => a.order - b.order);

// ---- Glossary, from the Astro content collection (only terms with a published page). ----
const glossDir = join(site, 'src', 'content', 'glossary');
const glossary = [];
for (const name of readdirSync(glossDir).filter(f => f.endsWith('.md')).sort()) {
  const { data, body } = frontmatter(join(glossDir, name));
  const slug = data.slug ?? name.slice(0, -3);
  const path = `/wiki/${slug}/`;
  if (!published.has(path)) continue;
  const definition = cleanText(stripMd(body.replace(/\]\(\.\.\/([a-z0-9-]+)\/\)/g, `](${ORIGIN}/wiki/$1/)`))).trim();
  glossary.push({
    slug, path, url: ORIGIN + path, term: data.term, summary: data.summary, category: data.category,
    aliases: data.aliases ?? [], related: (data.related ?? []).filter(r => published.has(`/wiki/${r}/`)),
    definition, sources: (data.sources ?? []).map(s => ({ label: s.label, url: s.url })),
  });
}

// ---- Level-aware explanations already written for the quest guide. ----
const explanations = (answers.general ?? []).map(g => ({ id: g.id, question: g.question, answers: Object.fromEntries(LEVELS.map(l => [l, stripMd(g.answers[l])])) }));

// ---- Games: the published /games/ pages, their how-to-play steps, and field games. ----
const gamesDir = join(site, 'src', 'games');
const fieldGames = (await import(pathToFileURL(join(gamesDir, 'field-games.mjs')).href)).FIELD_GAMES ?? [];
const games = [];
for (const page of pages.filter(p => p.kind === 'game' && p.path !== '/games/')) {
  const id = page.path.split('/')[2];
  let steps = [], keys = '';
  const stepsFile = join(gamesDir, id, 'steps.mjs');
  if (existsSync(stepsFile)) {
    const mod = await import(pathToFileURL(stepsFile).href);
    steps = (mod.STEPS ?? []).map(s => ({ title: s.title, text: stripMd(s.text) }));
    keys = mod.KEYS ?? '';
  }
  const field = fieldGames.find(g => g.id === id);
  const quest = quests.find(q => q.tool?.url?.split("#")[0] === page.url || q.id === id);
  games.push({
    id, path: page.path, url: page.url, name: page.title.replace(/\s*[·|-].*$/, '').trim() || id,
    summary: field?.brief ?? page.description, kind: field ? 'field' : 'browser',
    quest: quest ? { id: quest.id, title: quest.title, url: quest.url } : null, steps, keys,
  });
}

// ---- Parts lists: every list of parts or print files on the published hardware page. ----
const parts = [];
{
  const file = join(dist, 'hardware', 'index.html');
  const root = parseHtml(readFileSync(file, 'utf8'));
  for (const section of root.querySelectorAll('main section')) {
    const h2 = section.querySelector('h2');
    if (!h2) continue;
    const items = section.querySelectorAll('dl > div').map(row => {
      const a = row.querySelector('dt a');
      return { name: cleanText(row.querySelector('dt')?.text ?? '').trim(), url: absolute(a?.getAttribute('href'), ORIGIN + '/hardware/'), note: cleanText(row.querySelector('dd')?.text ?? '').trim() };
    }).filter(i => i.name);
    const extra = section.querySelectorAll('p').map(p => cleanText(p.text).trim()).filter(t => /you('|’)ll also need|you will also need|you need/i.test(t))
      .flatMap(t => t.split(/(?<=\.)\s+/).filter(x => /need/i.test(x)));
    if (!items.length && !extra.length) continue;
    const id = (h2.getAttribute('id') ?? h2.text).replace(/-title$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const intro = section.querySelectorAll('p').map(p => cleanText(p.text).trim()).find(t => t.length > 60) ?? '';
    parts.push({ id, title: cleanText(h2.text).trim(), url: `${ORIGIN}/hardware/#${h2.getAttribute('id') ?? ''}`, intro, items, alsoNeeded: extra });
  }
}

function stripMd(s) { return String(s ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim(); }
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== '_astro') yield* walk(full); } else yield full;
  }
}

const index = {
  schema: 1,
  origin: ORIGIN,
  // Build time only: lets clients see how fresh the copy is. No personal data.
  builtAt: new Date().toISOString(),
  counts: { pages: pages.length, quests: quests.length, glossary: glossary.length, games: games.length, parts: parts.length, explanations: explanations.length },
  pages, quests, glossary, explanations, games, parts,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(index));
console.log(`wrote ${relative(process.cwd(), out)}: ${JSON.stringify(index.counts)} (${(JSON.stringify(index).length / 1024).toFixed(0)} KiB)`);
