# CubeSat Classroom MCP server, plugin and skill

A read-only [Model Context Protocol](https://modelcontextprotocol.io/) server that lets a real-time intelligence assistant search, read and cite the published [cubesatclass.org](https://cubesatclass.org/) lessons, quests, glossary, games and parts lists. It comes with a plugin package and an [Agent Skills](https://agentskills.io/) `SKILL.md` for tutoring.

It is for learners 13 and up and the adults who guide them. There is no account, no sign-in, and nothing to configure.

| | |
| --- | --- |
| Remote endpoint (planned) | `https://mcp.cubesatclass.org/mcp`, Streamable HTTP, no auth |
| Local command | `cubesatclass-mcp` (stdio, offline, same tools) |
| Plugin | [plugin/cubesat-class/](plugin/cubesat-class/) |
| Skill | [plugin/cubesat-class/skills/cubesat-class/SKILL.md](plugin/cubesat-class/skills/cubesat-class/SKILL.md) |
| Privacy and terms | https://cubesatclass.org/privacy/ · https://cubesatclass.org/terms/ |

> **Status:** not deployed and not published. The endpoint goes live only after Kyle approves the deploy steps below. Until then, use the local command or `npm run dev`.

## What it can do

**Tools** (all read-only: `readOnlyHint: true`, `openWorldHint: false`)

| Tool | What it returns |
| --- | --- |
| `search_docs` | Ranked pages with title, URL and snippet. Filter by kind: quest, glossary, game, hub, page |
| `get_page` | One published page as text, by path or cubesatclass.org URL, in parts if long |
| `list_quests`, `get_quest` | The browser quests, their time, skill, tool and level outline |
| `list_lessons`, `get_lesson` | Each quest's beginner, intermediate or professional steps, check, talk-it-over, hint and why |
| `explain_concept` | A level-aware explanation from the quest guide and glossary, with links |
| `glossary` | One term (by name or alias) or the whole wiki by category |
| `game_info` | How to play each game, its controls and its quest |
| `parts_list` | The print files and parts on /hardware/ |
| `search`, `fetch` | The same search and page read in the JSON shape ChatGPT connectors and deep research expect |

**Resources:** every published page as `https://cubesatclass.org/...` (Markdown), `cubesat://about`, and the templates `cubesat://quest/{id}/{level}` and `cubesat://glossary/{slug}`, with completions.

**Prompts:** `teach_me(topic, level)`, `quiz_me(topic, level, questions)`, `check_my_work(quest_id, level)`, `plan_a_class(minutes, level)`, `flashcards(category)`.

**It cannot:** write or change anything, control hardware, join or command a MoQ relay or game, see accounts or personal data, or open any website. All content is a build-time copy of the published site.

## Endpoint plan

| Option | Pros | Cons |
| --- | --- | --- |
| **`mcp.cubesatclass.org`, its own Worker (recommended)** | Separate from the site Worker: no access to its secrets (preview password, guide key, MoQ signing key), its own rate limit, logs and rollback. A bad MCP deploy can't break the site, and the reverse. Easy to find and to list in plugin stores. | One more DNS record and Worker to deploy. |
| `cubesatclass.org/mcp` routed to the existing site Worker | One hostname; no new DNS. | The MCP code would run inside the Worker that holds the site's secrets and preview gate, so a bug there has a bigger blast radius. Site and MCP deploys and rollbacks are tied together. The site's HTML security headers and preview gate would need exceptions. |
| `cubesatclass.org/mcp*` route to this separate Worker | One hostname and still isolated. | Route precedence with the site's custom domain is easy to get wrong, and a route change touches the main site's zone config. |

**Recommendation:** `https://mcp.cubesatclass.org/mcp` on the separate `cubesat-classroom-mcp` Worker. `wrangler.jsonc` already declares that custom domain, `workers_dev: false` and `preview_urls: false`, so there is exactly one public address.

## Install

Full guide and per-client support matrix: [clients/CLIENTS.md](clients/CLIENTS.md), with a ready
config file for each client in [clients/](clients/). The URL works only after the deploy; until
then use `http://127.0.0.1:8787/mcp` from `npm run dev`, or the stdio server.

| Client | Quickest way |
| --- | --- |
| Grok (grok.com) | grok.com/connectors → New Connector → Custom → `https://mcp.cubesatclass.org/mcp` |
| Grok Build CLI | `grok mcp add --transport http cubesat-class https://mcp.cubesatclass.org/mcp` |
| Claude Code | `/plugin marketplace add steelhead99x/cubesat-classroom` then `/plugin install cubesat-class@cubesat-classroom` |
| claude.ai / Claude Desktop | Connectors → Add custom connector → the URL → No sign in |
| ChatGPT | chatgpt.com/plugins → Add custom MCP server → the URL → No authentication |
| Codex | `codex mcp add cubesat-class --url https://mcp.cubesatclass.org/mcp` |
| Gemini CLI | `gemini mcp add --transport http cubesat-class https://mcp.cubesatclass.org/mcp` |
| Cursor | install the plugin from this repo, or `clients/cursor-mcp.json` → `.cursor/mcp.json` |
| VS Code + Copilot | `code --add-mcp '{"name":"cubesat-class","type":"http","url":"https://mcp.cubesatclass.org/mcp"}'` |
| Others (Windsurf/Devin, Zed, Continue, Cline, goose, LM Studio, Open WebUI) | see [clients/CLIENTS.md](clients/CLIENTS.md) |
| Any stdio client | `npx -y @cubesatclass/mcp` (after the npm publish), or `node mcp/src/stdio.mjs` after `npm run index` |

**The skill alone:** copy `plugin/cubesat-class/skills/cubesat-class/` into `.agents/skills/`, `.claude/skills/`, `.cursor/skills/` or `.grok/skills/`.

**The plugin as its own repo:** the plugin folder is self-contained (manifests at its root,
relative paths only, licence copies). `bash scripts/export-plugin.sh <empty dir>` copies it out
for a standalone repo; Cursor and the Agent Plugins standard then find `plugin.json` at the
repo root. In this repo, Cursor finds it through the root `.cursor-plugin/marketplace.json`
(multi-plugin layout), Claude Code and Grok through `.claude-plugin/marketplace.json`, and
Codex through `.agents/plugins/marketplace.json`.

## Safety and security

- **Read-only and closed:** no write tools, no hardware or MoQ code, no accounts, no secrets, no KV or databases. The only binding is the rate limit.
- **Content from the published site only:** `scripts/build-index.mjs` indexes `site/dist` (the pages in the sitemap) and the Astro content behind them. `get_page` accepts only cubesatclass.org paths and never fetches anything.
- **Limits:** 300 requests a minute per caller (IPv4 address, or IPv6 /64 prefix so rotating addresses inside one network share a budget; `src/ratekey.mjs`) (Workers rate limit binding `MCP_LIMIT`), 16 KiB request bodies (checked while streaming), at most 5 JSON-RPC messages per request, queries up to 200 characters counted as Unicode code points, ids up to 80 characters, invalid UTF-8 refused, and tool output capped at 12,000 characters.
- **Origin policy:** requests without an `Origin` header (desktop, CLI and server-side clients) are allowed. Browser requests are allowed only from cubesatclass.org, claude.ai, chatgpt.com, grok.com, cursor.com and the local MCP Inspector, with no credentials. Override with the `ALLOWED_ORIGINS` variable if needed.
- **Prompt-injection safe output:** site text is returned inside `<cubesat_content source="..." trust="published-site-data">` markers that the text cannot close, with a note that it is data. Control, zero-width and bidi-override characters are removed. User text in prompts is quoted as a topic name.
- **Ages 13 and up:** personal details (email, phone, address, "my name is", age, school) are never used or echoed, and requests about self-harm, sexual content, drugs, weapons, or radio jamming get a short redirect to a trusted adult or the licensing rules.
- **Logging without personal data:** one JSON line per request with `evt`, `path`, `method`, `rpc`, `tool`, `status`, `ms` and, on failures, `reason` or `err`. Every value is a fixed label from an allowlist (unknown values become `unknown_path`, `unknown_method`, `unknown_rpc`, `unknown_tool` or `error`), so nothing a caller types is logged. No IP address, user agent, origin, headers, query text, arguments or ids. Cloudflare's automatic invocation logs (which hold the request URL) are off in `wrangler.jsonc`.
- **Wording:** user-facing copy calls the assistant a real-time intelligence assistant or tutor (checked by `tests/guarantees.test.mjs`).

The full review is in [SECURITY-REVIEW.md](SECURITY-REVIEW.md).

## Configuration

There are no secrets. Three optional names, all documented here:

| Name | Where | What it does |
| --- | --- | --- |
| `MCP_LIMIT` | Rate limit binding in `wrangler.jsonc` (`ratelimits`) | 300 requests a minute per IPv4 address or IPv6 /64. Without it (tests, stdio) there is no limit. |
| `ALLOWED_ORIGINS` | Optional Worker variable, comma-separated | Replaces the default browser Origin allowlist. Not set by default; set it with `npx wrangler deploy --var ALLOWED_ORIGINS:...` only if a new browser client needs it. |
| `SITE_DIST` | Environment variable for `npm run index` | Index a site build other than `../site/dist`. |

## Develop

Needs Node.js 22.23.4 or later (the site's Astro version requires it).

```sh
(cd ../site && npm ci && npm run build)   # the published site build
npm ci
npm run index        # writes generated/index.json from site/dist
npm run typecheck
npm test             # every tool, resource and prompt over memory, stdio and HTTP
npm run dry-run      # bundles the Worker without deploying
npm run dev          # wrangler dev on http://127.0.0.1:8787/mcp
npm run smoke -- http://127.0.0.1:8787/mcp   # or: npm run smoke -- stdio
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8787/mcp --transport http --method tools/list
```

`bash scripts/inspector-smoke.sh` runs MCP Inspector's CLI against every tool, resource and prompt over both stdio and HTTP. `MCP_URL=http://127.0.0.1:8787/mcp bash scripts/client-smoke.sh` installs the shipped client configs into throwaway HOME folders and checks that the Claude Code, Codex, Gemini and Grok Build CLIs connect (it skips any CLI that is not installed). `node scripts/security-probe.mjs http://127.0.0.1:8787/mcp --rate` runs the black-box security probe.

## Deploy (needs Kyle's OK)

Nothing here deploys on merge. These are the exact steps to approve:

```sh
cd site && npm ci && npm run build && cd ../mcp
npm ci && npm run index && npm test && npm run dry-run
npx wrangler deploy          # creates Worker cubesat-classroom-mcp and the mcp.cubesatclass.org custom domain (DNS record + certificate)
npm run smoke -- https://mcp.cubesatclass.org/mcp
curl -s https://mcp.cubesatclass.org/ | jq .readOnly          # true
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Origin: https://evil.example' -H 'content-type: application/json' -d '{}' https://mcp.cubesatclass.org/mcp   # 403
```

Rollback: `npx wrangler rollback` (or delete the Worker and its custom domain to take it down entirely). Redeploy after each site content change so the index stays current.

Publishing the npm package (`@cubesatclass/mcp`) is separate and also needs Kyle's OK: it is `"private": true` until then, so `npm publish` refuses.
