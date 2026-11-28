# Pull request to xai-org/plugin-marketplace (Grok Build catalog)

Repo: https://github.com/xai-org/plugin-marketplace. Process: its [CONTRIBUTING.md](https://github.com/xai-org/plugin-marketplace/blob/main/CONTRIBUTING.md) and [README.md](https://github.com/xai-org/plugin-marketplace/blob/main/README.md).

> Generated from `listing.json` by `scripts/build-forms.mjs`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.
> The MCP address is **PROPOSED: not live. Confirm the final address with the MCP worker before any form is submitted.**

1. Fork the repo. Branch from `main`.
2. Pin the plugin commit: `git ls-remote https://github.com/steelhead99x/cubesat-classroom.git HEAD`. It must be a full 40-character lowercase SHA that is public.
3. Append `grok/marketplace-entry.json` to `plugins` in `.grok-plugin/marketplace.json`, with that SHA in `source.sha`.
4. `python3 scripts/generate-plugin-index.py`, then `python3 scripts/validate-catalog.py`, then `python3 scripts/generate-plugin-index.py --check`. `grok/dry-run.sh` runs all three against a throwaway clone.
5. Open the PR with the template. Suggested answers:

- Plugin name: cubesat-class
- Type: remote source (path `mcp/plugin/cubesat-class` in the repo)
- Homepage: https://cubesatclass.org/
- Own or right to distribute: yes, a volunteer project by hi-kd. Licence MIT OR Apache-2.0.
- Source repo under an official org: **no, see the ownership note in the README.** The repo is under a personal GitHub account.
- Security: no `curl | bash`, no downloads, no secrets, no hooks. One remote MCP server over HTTPS with no credentials.
- Network endpoints: https://mcp.cubesatclass.org/mcp (read-only, serves published cubesatclass.org content).
- Credentials needed: none.

