// Every shipped client config parses, points at the one public endpoint, carries no
// credentials, and uses the transport field its client documents (checked against each
// client's official docs on 2026-11-28; see clients/CLIENTS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';

const dir = new URL('../clients/', import.meta.url);
const URL_ = 'https://mcp.cubesatclass.org/mcp';
const read = (/** @type {string} */ f) => readFileSync(new URL(f, dir), 'utf8');
/** @param {string} f */
const json = f => JSON.parse(read(f));

test('every client file parses and names only the public endpoint', () => {
  const files = readdirSync(dir).filter(f => f !== 'CLIENTS.md');
  assert.ok(files.length >= 16);
  for (const f of files) {
    const raw = read(f);
    if (f.endsWith('.json')) JSON.parse(raw);
    else if (f.endsWith('.yaml')) parseYaml(raw);
    else if (f.endsWith('.toml')) assert.match(raw, /^\[mcp_servers\.cubesat-class\]\nurl = "https:\/\/mcp\.cubesatclass\.org\/mcp"$/m);
    else assert.fail(`unexpected file ${f}`);
    const urls = raw.match(/https?:\/\/[^\s"']+/g) ?? [];
    for (const u of urls) assert.equal(u, URL_, `${f} names ${u}`);
    assert.doesNotMatch(raw, /authorization|bearer|token|secret|api[_-]?key|headers/i, f);
  }
});

test('each config uses the shape its client documents', () => {
  const s = (/** @type {any} */ c) => c.mcpServers['cubesat-class'];
  assert.deepEqual(s(json('cursor-mcp.json')), { url: URL_ });
  assert.deepEqual(s(json('lmstudio-mcp.json')), { url: URL_ });
  assert.deepEqual(s(json('claude-code-mcp.json')), { type: 'http', url: URL_ });
  assert.deepEqual(s(json('vscode-copilot-mcp.json')), { type: 'http', url: URL_ });
  assert.deepEqual(json('vscode-legacy-mcp.json').servers['cubesat-class'], { type: 'http', url: URL_ });
  assert.deepEqual(s(json('gemini-settings.json')), { httpUrl: URL_ }, 'Gemini: url means SSE, httpUrl means Streamable HTTP');
  assert.deepEqual(s(json('windsurf-mcp_config.json')), { serverUrl: URL_ });
  assert.deepEqual(s(json('devin-cli-mcp_config.json')), { url: URL_, transport: 'http' });
  assert.deepEqual(s(json('cline_mcp_settings.json')), { type: 'streamableHttp', url: URL_ }, 'Cline: no type means SSE');
  assert.deepEqual(json('zed-settings.json').context_servers['cubesat-class'], { url: URL_ });
  assert.deepEqual(s(json('claude-desktop-stdio.json')), { command: 'npx', args: ['-y', '@cubesatclass/mcp'] });
  const xai = json('xai-responses-tool.json');
  assert.equal(xai.type, 'mcp'); assert.equal(xai.server_url, URL_); assert.match(xai.server_label, /^[a-z_]+$/);
  const cont = parseYaml(read('continue-cubesat-class.yaml'));
  assert.equal(cont.schema, 'v1');
  assert.deepEqual(cont.mcpServers[0], { name: 'cubesat-class', type: 'streamable-http', url: URL_ });
  const goose = parseYaml(read('goose-config.yaml')).extensions['cubesat-class'];
  assert.equal(goose.type, 'streamable_http'); assert.equal(goose.uri, URL_);
});

test('the stdio command matches the package bin', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.name, '@cubesatclass/mcp');
  assert.ok(pkg.bin['cubesatclass-mcp']);
});
