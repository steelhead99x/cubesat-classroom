// Static checks on the source and config: nothing that could write, fetch, hold a secret or
// reach hardware, and user-facing copy that says real-time intelligence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (/** @type {string} */ p) => readFileSync(join(root, p), 'utf8');
const files = (/** @type {string} */ dir) => readdirSync(join(root, dir)).flatMap(f => statSync(join(root, dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]);
const src = files('src').filter(f => f.endsWith('.mjs')).map(f => [f, read(f)]);
const stripComments = (/** @type {string} */ s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('server source makes no network calls and reads no secrets or storage', () => {
  for (const [f, code] of src) {
    const c = stripComments(code);
    assert.doesNotMatch(c, /(^|[^\w])fetch\s*\((?![^)]*\)\s*\{)/, `${f}: no outbound fetch (the Worker's own fetch handler is allowed)`);
    assert.doesNotMatch(c, /\bWebSocket\b|\bconnect\(\s*['"`]|node:net|node:http|node:https|node:child_process/, `${f}: no sockets or processes`);
    assert.doesNotMatch(c, /env\.(?!MCP_LIMIT\b|ALLOWED_ORIGINS\b)[A-Z_]+/, `${f}: only the rate limit binding and origin list are read from env`);
    assert.doesNotMatch(c, /\.put\(|\.delete\(|writeFile|appendFile/, `${f}: no writes`);
    assert.doesNotMatch(c, /@moq\/|MOQ_GAMES|serialport|\bgpio\b|games-token/i, `${f}: no MoQ or hardware code`);
  }
});

test('Worker config: no secrets, vars, storage or service bindings; no workers.dev', () => {
  const cfg = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
  assert.equal(cfg.workers_dev, false);
  assert.equal(cfg.preview_urls, false);
  for (const key of ['vars', 'kv_namespaces', 'd1_databases', 'r2_buckets', 'durable_objects', 'services', 'queues', 'secrets', 'ai', 'browser', 'vectorize', 'hyperdrive', 'send_email']) {
    assert.equal(cfg[key], undefined, key);
  }
  assert.deepEqual(cfg.ratelimits.map((/** @type {any} */ r) => r.name), ['MCP_LIMIT']);
  assert.deepEqual(cfg.routes, [{ pattern: 'mcp.cubesatclass.org', custom_domain: true }]);
  // Invocation logs would store the caller's request URL and connection details.
  assert.equal(cfg.observability.logs.invocation_logs, false);
  assert.equal(cfg.observability.traces.enabled, false);
});

test('plugin manifests agree on name, URLs and the endpoint', () => {
  const base = 'plugin/cubesat-class/';
  const portable = JSON.parse(read(base + 'plugin.json'));
  const claude = JSON.parse(read(base + '.claude-plugin/plugin.json'));
  const cursor = JSON.parse(read(base + '.cursor-plugin/plugin.json'));
  const mcp = JSON.parse(read(base + 'mcp.json'));
  const dotMcp = JSON.parse(read(base + '.mcp.json'));
  for (const m of [portable, claude, cursor]) {
    assert.equal(m.name, 'cubesat-class');
    assert.equal(m.version, JSON.parse(read('package.json')).version);
    assert.equal(m.description, portable.description);
  }
  assert.equal(claude.privacyPolicyUrl, 'https://cubesatclass.org/privacy/');
  assert.equal(claude.termsOfServiceUrl, 'https://cubesatclass.org/terms/');
  assert.equal(portable.extensions['com.openai'].interface.privacyPolicyURL, 'https://cubesatclass.org/privacy/');
  assert.equal(portable.extensions['com.openai'].interface.termsOfServiceURL, 'https://cubesatclass.org/terms/');
  assert.equal(mcp.mcpServers['cubesat-class'].url, 'https://mcp.cubesatclass.org/mcp');
  assert.equal(mcp.mcpServers['cubesat-class'].type, 'streamable-http');
  assert.equal(dotMcp.mcpServers['cubesat-class'].url, 'https://mcp.cubesatclass.org/mcp');
  assert.ok(statSync(join(root, base, 'assets/logo-512.png')).size > 1000);
  const all = JSON.stringify([portable, claude, cursor, mcp, dotMcp]);
  assert.doesNotMatch(all, /authorization|bearer|token|secret|api[_-]?key/i, 'no credentials in any manifest');
});

test('plugin keywords stay brand-scoped and the folder works as its own repo', () => {
  const base = 'plugin/cubesat-class/';
  const brand = ['cubesat classroom', 'cubesatclass', 'cubesatclass.org', 'cubesat class'];
  const manifests = ['plugin.json', '.claude-plugin/plugin.json', '.cursor-plugin/plugin.json'].map(f => JSON.parse(read(base + f)));
  const markets = ['../.claude-plugin/marketplace.json', '../.cursor-plugin/marketplace.json'].map(f => JSON.parse(read(f)));
  for (const m of [...manifests, ...markets.map(x => x.plugins[0])]) {
    assert.equal(m.name, 'cubesat-class');
    assert.deepEqual(m.keywords, brand, 'generic keywords trigger the plugin on unrelated requests');
  }
  // Every relative path a manifest names must resolve inside the plugin folder, so the folder
  // can be copied out and published on its own (Cursor reads plugin.json at the repo root).
  const paths = JSON.stringify(manifests).match(/"(\.\/)?(assets|skills)\/[^"]+"/g) ?? [];
  assert.ok(paths.length >= 3);
  for (const p of paths) {
    const rel = p.slice(1, -1).replace(/^\.\//, '');
    assert.doesNotMatch(rel, /\.\./);
    assert.ok(statSync(join(root, base, rel)).isFile(), rel);
  }
  for (const f of ['LICENSE-MIT', 'LICENSE-APACHE', 'README.md', 'mcp.json', 'skills/cubesat-class/SKILL.md']) {
    assert.ok(statSync(join(root, base, f)).isFile(), f);
  }
  const png = readFileSync(join(root, base, 'assets/logo-512.png'));
  assert.equal(png.readUInt32BE(16), 512);
  assert.equal(png.readUInt32BE(20), 512);
});

test('SKILL.md follows the Agent Skills format and always cites cubesatclass.org', () => {
  const dir = 'plugin/cubesat-class/skills/cubesat-class/';
  const raw = read(dir + 'SKILL.md');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, 'frontmatter');
  const fm = parseYaml(m[1]);
  assert.equal(fm.name, 'cubesat-class');
  assert.match(fm.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(fm.name.length <= 64);
  assert.ok(typeof fm.description === 'string' && fm.description.length > 50 && fm.description.length <= 1024);
  assert.ok(!fm.compatibility || fm.compatibility.length <= 500);
  for (const v of Object.values(fm.metadata ?? {})) assert.equal(typeof v, 'string');
  assert.ok(m[2].split('\n').length < 500);
  assert.match(m[2], /Cite a full `https:\/\/cubesatclass\.org\/\.\.\.` URL for every fact/);
});

test('user-facing copy says real-time intelligence, never SI or AI', () => {
  const copy = [
    'src/server.mjs', 'src/http.mjs', 'README.md', 'plugin/cubesat-class/AGENTS.md', 'plugin/cubesat-class/README.md',
    'plugin/cubesat-class/skills/cubesat-class/SKILL.md', 'plugin/cubesat-class/skills/cubesat-class/references/tools.md',
    'plugin/cubesat-class/plugin.json', 'plugin/cubesat-class/.claude-plugin/plugin.json', 'plugin/cubesat-class/.cursor-plugin/plugin.json',
    'clients/CLIENTS.md', '../.claude-plugin/marketplace.json', '../.cursor-plugin/marketplace.json', '../.agents/plugins/marketplace.json',
  ];
  for (const f of copy) {
    const text = stripComments(read(f));
    assert.doesNotMatch(text, /\bAI\b|\bA\.I\./, f); // case-sensitive: "claude.ai" is a hostname, not copy
    assert.doesNotMatch(text, /artificial intelligence/i, f);
    assert.doesNotMatch(text, /\bSI\b|super ?intelligence/i, f); // project wording: "real-time intelligence"
  }
  for (const f of ['src/server.mjs', 'README.md', 'plugin/cubesat-class/AGENTS.md', 'plugin/cubesat-class/skills/cubesat-class/SKILL.md']) {
    assert.match(read(f), /real-time intelligence/, f);
  }
});
