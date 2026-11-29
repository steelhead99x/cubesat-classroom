#!/usr/bin/env node
// Checks listing.json and the assets against the published limits of every store form.
// Limits are from the official pages listed in REQUIREMENTS.md. No dependencies.
//
//   node plugin/store/scripts/check-listing.mjs            # offline checks
//   node plugin/store/scripts/check-listing.mjs --live     # also fetch the public URLs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = JSON.parse(fs.readFileSync(path.join(root, 'listing.json'), 'utf8'));
const live = process.argv.includes('--live');
let failures = 0;
const ok = (name, detail = '') => console.log(`ok    ${name}${detail ? ' ' + detail : ''}`);
const bad = (name, detail) => { failures++; console.log(`FAIL  ${name} ${detail}`); };
const max = (name, text, limit) => ([...String(text)].length <= limit ? ok(name, `(${[...String(text)].length}/${limit})`) : bad(name, `${[...String(text)].length} > ${limit}`));
const https = (name, url) => (/^https:\/\/[^\s@]+$/.test(url) ? ok(name) : bad(name, `not a plain https URL: ${url}`));

// xAI form: https://x.ai/bot/marketplace/submit-a-plugin (maxLength attributes read from the page)
max('grok form: brief description', L.briefDescription, 600);
max('grok form: testing instructions', L.testingInstructions, 600);
max('grok form: organization name', L.organizationName, 100);
max('grok form: organization handle', L.organizationHandle, 40);
/^[a-z0-9-]+$/.test(L.organizationHandle) ? ok('grok form: handle is lowercase, no spaces') : bad('grok form: handle', 'must be lowercase, no spaces');
const logoUrl = `https://raw.githubusercontent.com/steelhead99x/cubesat-classroom/main/plugin/store/assets/logo-512.png`;
max('grok form: logotype URL', logoUrl, 200);
max('grok form: MCP URL or repo', L.mcpUrl, 200);
max('grok form: work email', L.supportEmail, 254);
max('grok form: website URL', L.homepage, 200);
// xai-org/plugin-marketplace catalog
/^[a-z0-9]+(-[a-z0-9]+)*$/.test(L.id) && L.id.length <= 64 ? ok('grok catalog: kebab-case name') : bad('grok catalog: name', 'kebab-case, 1-64 chars');
L.keywords.every(k => !['satellite', 'radio', 'education', 'docs', 'api', 'learning'].includes(k.toLowerCase())) ? ok('grok catalog: keywords are brand-scoped') : bad('grok catalog: keywords', 'generic keyword');
// OpenAI plugin directory
max('openai: displayName', L.displayName, 30);
max('openai: shortDescription', L.shortDescription, 30);
max('openai: longDescription', L.longDescription, 4000);
L.defaultPrompts.length <= 3 ? ok('openai: defaultPrompt count', `(${L.defaultPrompts.length}/3)`) : bad('openai: defaultPrompt count', '> 3');
L.defaultPrompts.forEach((p, i) => max(`openai: defaultPrompt ${i + 1}`, p, 128));
L.keywords.length <= 25 ? ok('openai: keyword count') : bad('openai: keyword count', '> 25');
/^#[0-9a-fA-F]{6}$/.test(L.brandColor) ? ok('openai: brandColor format') : bad('openai: brandColor', 'needs #RRGGBB');
// Claude connectors directory
max('claude: server name', L.displayName, 100);
max('claude: one-liner', L.oneLiner, 200);
max('claude: description', L.longDescription, 2000);
L.claudeCategories.length >= 1 && L.claudeCategories.length <= 5 ? ok('claude: 1-5 categories') : bad('claude: categories', 'need 1 to 5');
// URLs
for (const k of ['homepage', 'privacyUrl', 'termsUrl', 'supportUrl', 'supportUrlFallback', 'mcpUrl', 'repo']) https(`url: ${k}`, L[k]);
/^[^@\s]+@[^@\s]+\.[a-z]+$/.test(L.supportEmail) ? ok('support email shape') : bad('support email', L.supportEmail);
// Plain copy: say real-time intelligence, never AI or SI; no emoji; no placeholders
const copy = [L.oneLiner, L.briefDescription, L.longDescription, L.testingInstructions, L.shortDescription, ...L.defaultPrompts, ...L.screenshots.map(s => s.alt)].join('\n');
/\b(AI|SI)\b|Super Intelligence/.test(copy) ? bad('wording', 'AI or SI appears; say real-time intelligence') : ok('wording: real-time intelligence, not AI or SI');
/\p{Extended_Pictographic}/u.test(copy) ? bad('wording', 'emoji in listing copy') : ok('wording: no emoji');
/\[[A-Z ]{3,}\]|TODO|lorem/i.test(copy) ? bad('wording', 'placeholder text') : ok('wording: no placeholders');
new RegExp(['Bit' + 'Prairie', 'Ky' + 'le', 'Dou' + 'glas'].join('|'), 'i').test(JSON.stringify(L)) ? bad('operator', 'a company or full name appears') : ok('operator: hi-kd only');
// Icons
const pngSize = f => { const b = fs.readFileSync(f); return b.toString('ascii', 1, 4) === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
for (const rel of [L.icons.primarySvg, L.icons.rounded]) {
  const f = path.join(root, rel); const svg = fs.readFileSync(f, 'utf8');
  const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  vb && vb[1] === vb[2] && Number(vb[1]) >= 48 && fs.statSync(f).size < 5 * 1024 * 1024 ? ok(`icon ${rel}`, `square viewBox ${vb[1]}`) : bad(`icon ${rel}`, 'needs a square viewBox of at least 48');
}
for (const rel of L.icons.png) {
  const f = path.join(root, rel); const s = pngSize(f);
  s && s[0] === s[1] && s[0] >= 48 && s[0] <= 4096 && fs.statSync(f).size < 5 * 1024 * 1024 ? ok(`icon ${rel}`, `${s[0]}x${s[1]}`) : bad(`icon ${rel}`, `needs a square PNG, 48 to 4096 px (got ${s})`);
}
// Screenshots (Claude's MCP App carousel spec, used as the bar for all stores: PNG, 1000 px wide or more, 3 to 5)
L.screenshots.length >= 3 && L.screenshots.length <= 5 ? ok('screenshots: 3 to 5') : bad('screenshots', 'need 3 to 5');
for (const s of L.screenshots) {
  const f = path.join(root, s.file); const d = pngSize(f);
  d && d[0] >= 1000 ? ok(`screenshot ${s.file}`, `${d[0]}x${d[1]}`) : bad(`screenshot ${s.file}`, 'PNG at least 1000 px wide');
  s.prompt && s.alt ? ok(`screenshot prompt and alt: ${path.basename(s.file)}`) : bad(`screenshot ${s.file}`, 'needs prompt and alt');
}
// Grok plugin drafts
for (const f of ['grok/plugin.json', 'grok/.mcp.json', 'grok/marketplace-entry.json']) { try { JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); ok(`json: ${f}`); } catch (e) { bad(`json: ${f}`, e.message); } }
const mcpFiles = ['grok/.mcp.json'];
const realPlugin = path.resolve(root, '../../mcp/plugin/cubesat-class');
if (fs.existsSync(path.join(realPlugin, '.mcp.json'))) mcpFiles.push(path.relative(root, path.join(realPlugin, '.mcp.json')));
for (const f of mcpFiles) {
  const mcp = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')).mcpServers[L.mcpServerKey];
  mcp && mcp.type === 'http' && mcp.url === L.mcpUrl && !mcp.headers ? ok(`${f}: http, no headers, matches listing`) : bad(f, 'must be type http, no headers, same URL as listing.json, under the key ' + L.mcpServerKey);
}
if (fs.existsSync(path.join(realPlugin, 'plugin.json'))) {
  const man = JSON.parse(fs.readFileSync(path.join(realPlugin, 'plugin.json'), 'utf8'));
  man.name === L.id ? ok('plugin.json name matches listing id') : bad('plugin.json name', `${man.name} != ${L.id}`);
}

if (live) {
  for (const k of ['homepage', 'privacyUrl', 'termsUrl', 'supportUrl', 'supportUrlFallback', 'repo']) {
    try { const r = await fetch(L[k], { redirect: 'follow' }); r.status === 200 ? ok(`live ${k}`, L[k]) : (k === 'supportUrl' ? console.log(`wait  live ${k} answers ${r.status} until the follow-up PR is deployed`) : bad(`live ${k}`, `${r.status} ${L[k]}`)); }
    catch (e) { bad(`live ${k}`, e.message); }
  }
  try {
    const r = await fetch(L.mcpUrl, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'listing-check', version: '0' } } }) });
    r.status === 200 ? ok('live MCP initialize', L.mcpUrl) : console.log(`wait  live MCP answers ${r.status}: not deployed yet (expected until the deploy is approved)`);
  } catch (e) { console.log(`wait  live MCP not reachable: ${e.cause?.code ?? e.message} (expected until it is deployed)`); }
}
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
