# CubeSat Classroom plugin

Packages the read-only `cubesat-class` MCP server (`https://mcp.cubesatclass.org/mcp`) and the `cubesat-class` tutoring skill, so a real-time intelligence assistant can teach from [cubesatclass.org](https://cubesatclass.org/) and cite every page it uses.

Install in Claude Code:

```
/plugin install cubesat-class --marketplace steelhead99x/cubesat-classroom
```

or, on older versions:

```
/plugin marketplace add steelhead99x/cubesat-classroom
/plugin install cubesat-class@cubesat-classroom
```

| File | Read by |
| --- | --- |
| `plugin.json`, `mcp.json` | Agent Plugins standard (Cursor, Codex and ChatGPT plugins, others) |
| `.claude-plugin/plugin.json`, `.mcp.json` | Claude Code and Anthropic's plugin directory |
| `.cursor-plugin/plugin.json` | Cursor Marketplace |
| `skills/cubesat-class/SKILL.md` | Any Agent Skills client |
| `AGENTS.md` | Agents that read AGENTS.md |
| `assets/logo-512.png` | Logo (navy plate, 512×512), the same file as `plugin/store/assets/logo-512.png` |
| `LICENSE-MIT`, `LICENSE-APACHE` | Licence copies, so this folder can be published as its own repo |

No account, no keys, no settings. Privacy: https://cubesatclass.org/privacy/ · Terms: https://cubesatclass.org/terms/

More: [mcp/README.md](../../README.md).
