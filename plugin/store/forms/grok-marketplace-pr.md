# Pull request to xai-org/plugin-marketplace (Grok Build catalog)

Repo: https://github.com/xai-org/plugin-marketplace. Process: its [CONTRIBUTING.md](https://github.com/xai-org/plugin-marketplace/blob/main/CONTRIBUTING.md) and [README.md](https://github.com/xai-org/plugin-marketplace/blob/main/README.md).

> Generated from `listing.json` by `scripts/build-forms.mjs`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.
> The MCP address is **PROPOSED: not live. Confirm the final address with the MCP worker before any form is submitted.**

1. Fork the repo. Branch from `main`.
2. Pin the plugin commit: the exact merge commit of #145, which added `mcp/plugin/cubesat-class`. Get it with `node plugin/store/scripts/check-pin.mjs`, then check it with `node plugin/store/scripts/check-pin.mjs <sha>`. Do not use HEAD: only that commit has been checked. Submit only if the check passes.
3. Append `grok/marketplace-entry.json` to `plugins` in `.grok-plugin/marketplace.json`, with that SHA in `source.sha`.
4. `python3 scripts/generate-plugin-index.py`, then `python3 scripts/validate-catalog.py`, then `python3 scripts/generate-plugin-index.py --check`. `bash grok/dry-run.sh <sha>` runs check-pin.mjs first, then all three against a throwaway clone, using the pinned commit.
5. Open the PR with the template. Suggested answers:

- Plugin name: cubesat-class
- Type: remote source (path `mcp/plugin/cubesat-class` in the repo)
- Homepage: https://cubesatclass.org/
- Own or right to distribute: yes, a volunteer project by hi-kd. Licence MIT OR Apache-2.0.
- Source repo under an official org: **no.** The repo stays on the personal account steelhead99x (owner's decision). Paste this mitigation into the PR notes:
  - Plain description in the form and PR: a free, volunteer, educational project for learners 13 and up. Not a company product.
  - Submitter named as hi-kd, the same operator wording as the site: "CubeSat Classroom is a volunteer project by hi-kd."
  - Contact on the form, the site, the privacy page and the plugin README: hello@cubesat.club (the cubesat.club domain is the project mailbox).
  - The cubesatclass.org site links to the repo steelhead99x/cubesat-classroom (home page and footer), and the repo README links back to cubesatclass.org, so the domain and the repo vouch for each other.
  - Open licence (MIT OR Apache-2.0), public source, no credentials, read-only tools, privacy and terms pages at cubesatclass.org.
  - No claim of an official xAI, Anthropic or Cursor partnership, and no use of their marks other than the plain store names.
- Security: no `curl | bash`, no downloads, no secrets, no hooks. One remote MCP server over HTTPS with no credentials.
- Network endpoints: https://mcp.cubesatclass.org/mcp (read-only, serves published cubesatclass.org content).
- Credentials needed: none.

