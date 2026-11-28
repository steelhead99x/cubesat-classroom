// Calls every tool, resource (and template) and prompt once through a connected MCP client
// and checks the basics. Used by the tests (in-memory, stdio, HTTP) and by `npm run smoke`.
import assert from 'node:assert/strict';

export const TOOLS = ['search_docs', 'get_page', 'list_quests', 'get_quest', 'list_lessons', 'get_lesson', 'explain_concept', 'glossary', 'game_info', 'parts_list', 'search', 'fetch'];
export const PROMPTS = ['teach_me', 'quiz_me', 'check_my_work', 'plan_a_class', 'flashcards'];

/** @param {any} r */
const text = r => r.content.map((/** @type {any} */ c) => c.text).join('\n');

/** @param {import('@modelcontextprotocol/sdk/client/index.js').Client} client */
export async function exerciseAll(client) {
  const report = [];
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), [...TOOLS].sort());
  for (const t of tools) {
    assert.equal(t.annotations?.readOnlyHint, true, `${t.name} readOnlyHint`);
    assert.equal(t.annotations?.destructiveHint, false, `${t.name} destructiveHint`);
    assert.equal(t.annotations?.openWorldHint, false, `${t.name} openWorldHint`);
  }
  const calls = {
    search_docs: { query: 'doppler shift' },
    get_page: { path: '/wiki/cubesat/' },
    list_quests: {},
    get_quest: { id: 'first-contact' },
    list_lessons: { level: 'intermediate' },
    get_lesson: { quest_id: 'light-and-shadow', level: 'professional' },
    explain_concept: { concept: 'ground station', level: 'beginner' },
    glossary: { term: 'LoRa' },
    game_info: { game: 'catch-the-pass' },
    parts_list: {},
    search: { query: '1U frame' },
    fetch: { id: '/hardware/' },
  };
  for (const name of TOOLS) {
    const r = await client.callTool({ name, arguments: calls[/** @type {keyof typeof calls} */ (name)] });
    assert.ok(!r.isError, `${name}: ${text(r)}`);
    const t = text(r);
    assert.match(t, /cubesatclass\.org/, `${name} cites the site`);
    if (name !== 'search' && name !== 'fetch') assert.match(t, /<cubesat_content source="https:\/\/cubesatclass\.org/, `${name} fences data`);
    report.push({ kind: 'tool', name, ok: true, chars: t.length });
  }
  const search = JSON.parse(text(await client.callTool({ name: 'search', arguments: { query: 'LoRa' } })));
  assert.ok(search.results.length > 0 && search.results.every((/** @type {any} */ r) => r.id && r.title && r.url.startsWith('https://cubesatclass.org/')));
  const fetched = JSON.parse(text(await client.callTool({ name: 'fetch', arguments: { id: search.results[0].id } })));
  assert.ok(fetched.id && fetched.title && fetched.text && fetched.url && fetched.metadata);

  const { resources } = await client.listResources();
  assert.ok(resources.length >= 90, `resources: ${resources.length}`);
  assert.ok(resources.every(r => r.uri === 'cubesat://about' || r.uri.startsWith('https://cubesatclass.org/')));
  for (const uri of ['cubesat://about', 'https://cubesatclass.org/', 'https://cubesatclass.org/quests/first-contact/', 'cubesat://quest/first-contact/beginner', 'cubesat://glossary/lora']) {
    const r = await client.readResource({ uri });
    assert.ok(r.contents[0] && 'text' in r.contents[0] && String(r.contents[0].text).length > 50, uri);
    report.push({ kind: 'resource', name: uri, ok: true });
  }
  const { resourceTemplates } = await client.listResourceTemplates();
  assert.deepEqual(resourceTemplates.map(t => t.uriTemplate).sort(), ['cubesat://glossary/{slug}', 'cubesat://quest/{id}/{level}']);

  const { prompts } = await client.listPrompts();
  assert.deepEqual(prompts.map(p => p.name).sort(), [...PROMPTS].sort());
  const args = {
    teach_me: { topic: 'Doppler shift', level: 'beginner' },
    quiz_me: { topic: 'LoRa', level: 'intermediate', questions: '3' },
    check_my_work: { quest_id: 'first-contact', level: 'beginner' },
    plan_a_class: { minutes: '45', level: 'beginner' },
    flashcards: { category: 'Radio' },
  };
  for (const name of PROMPTS) {
    const p = await client.getPrompt({ name, arguments: args[/** @type {keyof typeof args} */ (name)] });
    assert.ok(p.messages.length > 0 && p.messages[0].content.type === 'text', name);
    report.push({ kind: 'prompt', name, ok: true });
  }
  const done = await client.complete({ ref: { type: 'ref/prompt', name: 'check_my_work' }, argument: { name: 'quest_id', value: 'fi' } });
  assert.ok(done.completion.values.includes('first-contact'));
  report.push({ kind: 'completion', name: 'check_my_work.quest_id', ok: true });
  return report;
}
