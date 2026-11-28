# [S] Add a read-only learning MCP server, plugin and skill for cubesatclass.org

## Goal

SI assistants (Claude, Codex, ChatGPT, Grok, Cursor, Gemini and other MCP clients) can search, read and cite the published cubesatclass.org lessons, quests, glossary, games and parts lists through one read-only MCP server, packaged as a plugin with a tutoring skill. It is safe for learners 13 and up: no write tools, no hardware or MoQ control, no accounts, no personal data, no secrets, and no fetching of other websites.

## Plan

1. Add `mcp/` with its own Cloudflare Worker (`cubesat-classroom-mcp`) serving MCP Streamable HTTP at `/mcp`, stateless, with no auth, and a stdio command (`cubesatclass-mcp`) that serves the same tools offline.
2. Build `mcp/generated/index.json` at build time from `site/dist` (the pages in the published sitemap) and the Astro content behind them (quests, glossary, quest guide answers, game steps). The server reads only this index.
3. Tools: `search_docs`, `get_page`, `list_quests`, `get_quest`, `list_lessons`, `get_lesson`, `explain_concept`, `glossary`, `game_info`, `parts_list`, plus `search` and `fetch` in the ChatGPT connector shape. Every published page is a resource; quest lessons and glossary terms are resource templates. Prompts: `teach_me`, `quiz_me`, `check_my_work`, `plan_a_class`, `flashcards`.
4. Safety: Workers rate limit binding (120 a minute per address), 16 KiB bodies checked while streaming, at most 5 messages per request, 200-character queries counted as code points, UTF-8 checks, an Origin allowlist for browsers, site text fenced as data, personal-detail and unsafe-topic screening, security headers, and request logs with no IP address, user agent or query text.
5. Package `mcp/plugin/cubesat-class/` with the Agent Plugins `plugin.json` and `mcp.json`, the Claude Code `.claude-plugin/plugin.json` and `.mcp.json`, a Cursor `.cursor-plugin/plugin.json`, an Agent Skills `SKILL.md` that always cites cubesatclass.org URLs, and an `AGENTS.md`. List it in `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json` and `.agents/plugins/marketplace.json` at the repository root.
6. Add the MCP checks to `scripts/ci.sh`. Write `mcp/SECURITY-REVIEW.md` with findings and a score.
7. Do not deploy, add DNS or publish the npm package. Those steps are in `mcp/README.md` and need the project lead's OK.

### How to check

- [ ] In `site/`, `npm ci && npm run build`; then in `mcp/`, `npm ci && npm run index && npm run typecheck && npm test && npm run dry-run` all exit 0.
- [ ] `npm run smoke -- stdio` and, with `npm run dev` running, `npm run smoke -- http://127.0.0.1:8787/mcp` print every tool, resource and prompt as ok.
- [ ] `bash scripts/inspector-smoke.sh` passes over stdio and HTTP, and `node scripts/security-probe.mjs http://127.0.0.1:8787/mcp --rate` passes, including the 429 rate limit.
- [ ] `claude plugin validate mcp/plugin/cubesat-class` and `claude plugin validate .` pass.
- [ ] `get_page` refuses any URL that is not on cubesatclass.org, and no file in `mcp/src` calls `fetch`.
- [ ] `wrangler.jsonc` has no vars, secrets, KV, Durable Objects or service bindings, and `workers_dev` and `preview_urls` are false.
- [ ] `bash scripts/ci.sh` and `quest --root . check` exit 0, and the pull request was not merged or deployed automatically.
