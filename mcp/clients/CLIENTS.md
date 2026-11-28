# Connect CubeSat Classroom to your real-time intelligence client

One public endpoint, no account and no key:

```
https://mcp.cubesatclass.org/mcp      (Streamable HTTP, read-only, no sign-in)
```

> **Not live yet.** The address works only after the deploy is approved. Until then, run
> `npm run dev` in `mcp/` and use `http://127.0.0.1:8787/mcp`, or the local stdio server
> (`node mcp/src/stdio.mjs`, or `npx -y @cubesatclass/mcp` once the package is published).

Every file in this folder was written against the client's official docs as of 2026-11-28
(links below) and is checked by `tests/clients.test.mjs`. If a client changes its format, fix
the file and the test together.

## Support matrix

How each row was tested:

- **CLI smoke**: `scripts/client-smoke.sh` installs the file below into a throwaway HOME and
  asks the client's own CLI to connect to a local server (`wrangler dev`).
- **Plugin check**: the client's own plugin validator or installer, run on `plugin/cubesat-class`.
- **Protocol**: MCP Inspector 2.17.0 CLI and the MCP SDK client called every tool, resource,
  template, prompt and completion over both stdio and HTTP (`npm run smoke`, `scripts/inspector-smoke.sh`).
- **Docs**: the config shape was checked against the official docs and parse-tested, but the
  client was not run (desktop app, hosted service, or needs the public URL). Retest after deploy.

| Client | How to add it | File | Tested how |
| --- | --- | --- | --- |
| **Grok** (grok.com connectors) | grok.com/connectors → New Connector → Custom → paste the URL | none | Docs. Hosted, needs the public URL. |
| **Grok Build CLI** | `grok mcp add --transport http cubesat-class <URL>`, or the plugin: `grok plugin install steelhead99x/cubesat-classroom#mcp/plugin/cubesat-class` | `grok-config.toml` → `~/.grok/config.toml` | CLI smoke: `grok mcp doctor` (Grok 1.0.92): handshake OK, 12 tools. Plugin check: `grok plugin validate` and `grok plugin install` from a local path. Grok also reads Claude Code marketplaces and `.mcp.json`. |
| **xAI API** (Responses remote MCP tool) | add the tool object to `tools` | `xai-responses-tool.json` | Docs. xAI's servers call the URL, so it needs the public URL. |
| **Claude Code** | `/plugin marketplace add steelhead99x/cubesat-classroom` then `/plugin install cubesat-class@cubesat-classroom`, or `claude mcp add --transport http cubesat-class <URL>` | `claude-code-mcp.json` → a project `.mcp.json` | CLI smoke: `claude mcp list` shows Connected (Claude Code 2.1.332). Plugin check: `claude plugin validate` on the plugin and the marketplace, and a local marketplace install. |
| **Claude Desktop** | Settings → Connectors → Add custom connector → URL, "No sign in". The config file only runs local servers: | `claude-desktop-stdio.json` → `claude_desktop_config.json` (after the npm package is published) | Docs. The stdio server it starts passed the Protocol tests. |
| **claude.ai** (Pro, Max, Team, Enterprise) | Customize → Connectors → + Add → Add custom connector → URL → Authentication "No sign in". Team and Enterprise owners add it in Organization settings → Connectors first. | none | Docs. Hosted, needs the public URL. |
| **ChatGPT** (developer mode / custom MCP plugin) | chatgpt.com/plugins → + → Add custom MCP server → Server URL → No authentication | none | Docs. The `search` and `fetch` tools return the exact `structuredContent` shapes from OpenAI's company-knowledge spec, checked in `tests/server.test.mjs`. |
| **OpenAI Codex** (CLI and IDE) | `codex mcp add cubesat-class --url <URL>`, or the plugin via `.agents/plugins/marketplace.json` | `codex-config.toml` → `~/.codex/config.toml` | CLI smoke: `codex mcp list` reads the file (Codex 0.172.0). Connection itself not exercised by the CLI without a sign-in. |
| **Gemini CLI** | `gemini mcp add --transport http cubesat-class <URL>` | `gemini-settings.json` → `~/.gemini/settings.json` | CLI smoke: `gemini mcp list` shows Connected (Gemini CLI 0.71.1). Note: `httpUrl` is Streamable HTTP; plain `url` means SSE. The folder must be trusted. |
| **Cursor** | install the plugin (repo root `.cursor-plugin/marketplace.json`), or add the file | `cursor-mcp.json` → `.cursor/mcp.json` or `~/.cursor/mcp.json` | Docs. Plugin layout checked against Cursor's plugin reference (multi-plugin repo). |
| **VS Code + GitHub Copilot** | `code --add-mcp '{"name":"cubesat-class","type":"http","url":"<URL>"}'`, or the file | `vscode-copilot-mcp.json` → workspace `.mcp.json` or `~/.copilot/mcp-config.json` | Docs. `vscode-legacy-mcp.json` (`.vscode/mcp.json`, `"servers"`) is for older setups; VS Code marks it deprecated. |
| **Windsurf / Devin Desktop** (Cascade) | Cascade → MCP menu → Open MCP config file | `windsurf-mcp_config.json` → `~/.config/devin/mcp_config.json` | Docs. Remote servers use `serverUrl`. |
| **Devin CLI** | `devin mcp add cubesat-class <URL>` | `devin-cli-mcp_config.json` → `.devin/mcp_config.json` | Docs. |
| **Zed** | Agent panel → settings, or edit settings.json | `zed-settings.json` (merge `context_servers`) | Docs. |
| **Continue** | save the block file (agent mode only) | `continue-cubesat-class.yaml` → `.continue/mcpServers/` | Docs. |
| **Cline** | MCP Servers → Configure → edit `cline_mcp_settings.json` | `cline_mcp_settings.json` | Docs. `type: "streamableHttp"` is required; without it Cline uses SSE. |
| **goose** | `goose configure` → Add Extension → Remote Extension (Streamable HTTP), or the file, or the deeplink below | `goose-config.yaml` → `~/.config/goose/config.yaml` | Docs. |
| **LM Studio** (local models) | Program tab → Install → Edit mcp.json (0.3.17 or later) | `lmstudio-mcp.json` | Docs. Small local models may struggle with 12 tools; the `allowed tools` lists in each client can trim them. |
| **Ollama** (through Open WebUI) | Open WebUI admin → Settings → Integrations → External Tool Servers → + Add Connection → Type **MCP (Streamable HTTP)** → URL | none | Docs. Ollama itself has no MCP client; use a host app such as Open WebUI, LM Studio, goose or Continue. |
| **Any stdio client** | command `npx`, args `["-y", "@cubesatclass/mcp"]` | `claude-desktop-stdio.json` shape | Protocol tests over stdio, and `npx` from the packed tarball. Needs the npm publish (Kyle's OK). |
| **Agent Skills clients** (skill only) | copy `plugin/cubesat-class/skills/cubesat-class/` into `.agents/skills/`, `.claude/skills/`, `.cursor/skills/` or `.grok/skills/` | none | Format test in `tests/guarantees.test.mjs`. |

goose deeplink:

```
goose://extension?url=https%3A%2F%2Fmcp.cubesatclass.org%2Fmcp&type=streamable_http&id=cubesat-class&name=CubeSat%20Classroom&description=Read-only%20CubeSat%20Classroom%20lessons
```

## Hosted clients and the rate limit

claude.ai, ChatGPT, grok.com and the xAI API call the server from their own shared addresses,
and a classroom shares one school address. The limit is 300 requests a minute per address
for that reason. If people see "Too many requests", wait a minute; the operator can raise the
limit in `wrangler.jsonc`.

## Official docs used

- Grok Build MCP: https://docs.x.ai/build/features/mcp-servers · plugins: https://docs.x.ai/build/features/skills-plugins-marketplaces · connectors: https://docs.x.ai/grok/connectors · API: https://docs.x.ai/developers/tools/remote-mcp
- Claude connectors: https://support.claude.com/en/articles/11175166 · Claude Desktop local servers: https://modelcontextprotocol.io/docs/develop/connect-local-servers · Claude Code: https://code.claude.com/docs/en/mcp
- ChatGPT: https://developers.openai.com/api/docs/guides/developer-mode · search/fetch: https://developers.openai.com/api/docs/mcp · Codex: https://developers.openai.com/codex/mcp
- Gemini CLI: https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md
- Cursor: https://cursor.com/docs/mcp · plugins: https://cursor.com/docs/plugins/building
- VS Code: https://code.visualstudio.com/docs/copilot/customization/mcp-servers
- Windsurf/Devin: https://docs.windsurf.com/plugins/cascade/mcp · Devin CLI: https://docs.devin.ai/cli/extensibility/mcp/configuration
- Zed: https://zed.dev/docs/ai/mcp · Continue: https://docs.continue.dev/customize/deep-dives/mcp · Cline: https://docs.cline.bot/mcp/configuring-mcp-servers
- goose: https://goose-docs.ai/docs/getting-started/using-extensions · LM Studio: https://lmstudio.ai/docs/app/mcp · Open WebUI: https://docs.openwebui.com/features/extensibility/mcp
