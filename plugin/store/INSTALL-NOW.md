# Ways to use it today without any store review

These are official paths that do not need a listing. All of them need the endpoint to be deployed first. Nothing is deployed yet and the owner has not OK'd a deploy.

| Where | Steps | Official source | Tested here |
| --- | --- | --- | --- |
| Grok Bot (desktop app) | Connect apps, Add a custom connector, Name `CubeSat Classroom`, Type Remote HTTPS, Server URL = the endpoint, leave headers and OAuth empty, Add plugin. Or tell a Bot: "Add the MCP server at the endpoint as a custom connector." | https://docs.x.ai/grok-bot/computer-and-apps | No (needs the live endpoint) |
| Grok on the web | grok.com/connectors, New Connector, Custom, paste the endpoint. The server must be on the public internet. | https://docs.x.ai/grok/connectors | No (same reason) |
| Grok Build (terminal) | Add the repo as a plugin marketplace, then install: `grok plugin marketplace add https://github.com/steelhead99x/cubesat-classroom.git`, then `grok plugin install cubesat-class --trust`. Needs the root `.claude-plugin/marketplace.json` from the MCP worker's PR (Grok Build reads that file), which points at `mcp/plugin/cubesat-class`. | https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md | No. The `grok` CLI is not installed on this box. The catalog format was checked with xAI's own validator, see `grok/dry-run.sh`. |
| Cursor | Settings, MCP, add the endpoint, or install the plugin from the repo once it is listed. | https://cursor.com/docs/plugins/building | No |

The remote connector needs no sign-in, so there is nothing to paste and no secret to protect.
