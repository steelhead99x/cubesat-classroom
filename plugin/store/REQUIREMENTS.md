# Store requirements, from official sources only

Checked on 28 Nov 2026 (Pacific). Every fact has its page URL. Where a fact is **not published**, it says so. Third-party blog posts were used only to find the official pages and are not cited as proof.

## 1. Is there a public Grok plugin store submission process?

Yes, three official ones. They feed different catalogs.

| Path | What it is | Official source |
| --- | --- | --- |
| A. Submit-a-plugin form | One xAI form. "Distribute your plugin or MCP server to Grok (coming soon), Grok Bot, and Cursor users. Submit it below and we'll review it for the marketplace." | https://x.ai/bot/marketplace/submit-a-plugin |
| B. Pull request to the Grok Build catalog | "The marketplace is an open catalog. If you've built a plugin you want to share, submit a pull request to xai-org/plugin-marketplace." | https://x.ai/news/grok-plugin-marketplace and https://github.com/xai-org/plugin-marketplace |
| C. Cursor Marketplace | Grok Bot's Connect apps and the Cursor marketplace share Cursor's catalog. The form above lists Cursor as a target, and Cursor's own submission is at cursor.com/marketplace/publish. | https://cursor.com/docs/plugins/building and https://cursor.com/marketplace-publisher-terms |

There is also a no-review route, covered in [INSTALL-NOW.md](INSTALL-NOW.md): anyone can add a remote MCP server by URL in Grok Bot (https://docs.x.ai/grok-bot/computer-and-apps) or on grok.com (https://docs.x.ai/grok/connectors).

Not published by xAI: review criteria for form A, a review time for form A, a privacy-policy field, a screenshot field, a category field. The form says only "we'll review it". The form's terms are Cursor's Publisher Terms.

## 2. Path A: the xAI form

Fields, limits and rules read from the live page (https://x.ai/bot/marketplace/submit-a-plugin):

| Field | Required | Limit | Rule |
| --- | --- | --- | --- |
| First Name, Last Name | yes | 40 each | |
| Work Email | yes | 254 | |
| Organization Name | yes | 100 | |
| Organization Handle | yes | 40 | "Unique organization handle, no spaces or capitalization" |
| Website URL | no | 200 | |
| Logotype URL | yes | 200 | "1:1 SVG or PNG with a background plate". A link, not an upload. |
| Where do you want to be listed? | yes | | Grok (coming soon), Grok Bot, Cursor |
| MCP Server URL or Public GitHub Repository | yes | 200 | |
| Brief Description | yes | 600 | |
| Testing Instructions | yes | 600 | "A link or steps for testing locally and in-app" |
| Tested checkbox | yes | | "I've tested this plugin locally and in-app and confirmed it works as expected" |

Agreement on submit: Cursor Marketplace Publisher Terms (https://cursor.com/marketplace-publisher-terms, last updated 6 May 2026). Terms that matter to us:
- 2.2 Review: Anysphere verifies "Publisher's identity and business legitimacy" and reviews the Plugin's code. It may reject for any reason and does not give reasons.
- 4.2 The plugin's "terms of service, privacy policy, and all other applicable disclosures" must be visible to users.
- 4.3 Commercially reasonable security. Report incidents to legal@cursor.com.
- 4.4 The publisher provides end-user support.
- 2.1 After an update, the publisher requests a re-index.
- Only permissive open-source licences may be used for open-source components (3.3). Ours is MIT OR Apache-2.0.

## 3. Path B: xai-org/plugin-marketplace (Grok Build)

Source: https://github.com/xai-org/plugin-marketplace (CONTRIBUTING.md, README.md, PR template, `scripts/`). Read on 28 Nov 2026.

Manifest and package format
- A plugin is a directory with any of `skills/`, `commands/`, `agents/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json`. `plugin.json` is optional.
- Manifest lookup order: `plugin.json`, `.grok-plugin/plugin.json`, `.claude-plugin/plugin.json` (also `.cursor-plugin/plugin.json` for catalog metadata).
- `name`: required, kebab-case, 1 to 64 characters. Optional: `version`, `description`, `author`, `homepage`, `repository`, `license`, `keywords`, `logo`. Unknown fields are ignored. Source: https://docs.x.ai/build/features/skills-plugins-marketplaces and https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md
- MCP server entry in `.mcp.json`, for example `{"mcpServers":{"name":{"type":"http","url":"https://..."}}}` (this is the shape the Cal.com plugin in the catalog uses).
- Validate with `grok plugin validate ./my-plugin`.

Catalog entry (one object in `.grok-plugin/marketplace.json`)
- Required: `name` (kebab-case, unique), `source`. Recommended: `description`. Optional: `category`, `homepage`, `keywords`, `domains`, `version`, `author`, `tags`.
- Remote source: `{"source":"url","url":"https://github.com/org/repo.git","sha":"<full 40-char lowercase commit>","path":"optional/subdir"}`. A tag, branch or short SHA is rejected by `validate-catalog.py`. `path` must be a relative subdirectory.
- Local source: vendor files under `external_plugins/<name>/` with a `README.md` and a valid manifest.
- `python3 scripts/generate-plugin-index.py` must be run and its output committed. CI runs `validate-catalog.py` and `generate-plugin-index.py --check`.
- A bot bumps remote pins daily, gated on the manifest `version`. Set `version`.

Review (CONTRIBUTING.md "What review checks")
- Source legitimacy: "Official org vs personal/throwaway account; repo exists; SHA pinned; brand matches source". "A branded plugin sourced from `some-personal-account/...` reads as a possible impersonation and will be questioned."
- Security, static audit: no `curl | bash`, binary download-and-run, `eval` of remote content, `postinstall` fetch-and-run; no secret reads or undisclosed telemetry; no over-broad hooks or shell-exec MCP; no obfuscation; no prompt injection in `SKILL.md` or descriptions. "Declare any network endpoints your plugin calls and the credentials it needs, in your README."
- Components, duplication, conventions and CI.
- `keywords` and `domains` must be brand-scoped. Generic terms such as `postgres`, `database`, `api`, `cli`, `deploy` "get pushed back".
- Licence must be stated. `homepage` and a clear `description` are required in practice ("Missing homepage/README or a vague one-line description" is a listed reason to send a PR back).
- Review time: "We aim to do a first review pass quickly." No number is published.

Auth: the catalog has hosted-MCP entries with no sign-in and with OAuth. Nothing requires auth.
Privacy policy, terms, icons, screenshots, support contact: **no field and no rule** in this catalog. `logo` is an optional manifest field (relative path); the Neon and Cal.com entries ship `assets/logo.svg`.

## 4. Grok connectors (add by URL, no review)

- grok.com: "Your MCP server must be reachable over the public internet." Localhost and private addresses are rejected. Source: https://docs.x.ai/grok/connectors and https://docs.x.ai/grok/connectors/custom-mcp-tunneling (last updated 10 Oct 2026).
- Transport: the tunnelling page names Streamable HTTP and SSE. Streamable HTTP is the one to ship.
- Grok Bot: Connect apps, Add a custom connector, Remote HTTPS takes a Server URL, with optional HTTP headers and OAuth Client ID. If a team admin's MCP policy blocks the server it cannot be saved. Source: https://docs.x.ai/grok-bot/computer-and-apps
- OAuth tokens for apps are held on Cursor's connector backend, and the Bot calls tools without receiving them (same page). We use no OAuth.

## 5. Path C: Cursor Marketplace

Source: https://cursor.com/docs/plugins/building, section "Submitting a plugin", and the Publisher Terms above.
- Public Git repository. Valid root `plugin.json` (Agent Plugins standard) or `.cursor-plugin/plugin.json`. Submit the repo link at cursor.com/marketplace/publish.
- Checklist: unique lowercase kebab-case `name`; clear `description`; valid components and frontmatter; logo committed and referenced by relative path (optional, recommended); `README.md` with usage and configuration; relative manifest paths only (no `..`, no absolute paths); tested locally; `.cursor-plugin/marketplace.json` for multi-plugin repos.
- Logo: relative path to a file in the repo (example given: `assets/logo.svg`), or an absolute URL. No format list or pixel size is published.

## 6. Claude and OpenAI directories, briefly

Claude connectors directory (https://claude.com/docs/connectors/building/submission, https://claude.com/docs/connectors/building/review-criteria, https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)
- Remote HTTPS URL, Streamable HTTP preferred. No auth is allowed for public data. OAuth 2.0 only if tools act on a user's account.
- Every tool needs a `title` and `readOnlyHint` or `destructiveHint`. Tool names 64 characters or fewer. Descriptions must not tell the model how to behave.
- Listing: name up to 100, one-liner up to 200, description up to 2,000, 1 to 5 categories, documentation URL, privacy policy URL, support contact, icon, URL slug.
- Policy: clear privacy policy link covering collection, use and retention; verified contact and support channel; documentation; a standard test account with sample data; at least three working example prompts; keep the connector maintained; tell Anthropic about material changes.
- Anyone on a paid Claude plan can submit at claude.ai/directory/manage. Default listing is "Community" after automated scans. Some submissions get a human review. No review time is published. Screenshots (PNG, 1000 px or wider, 3 to 5) are only for MCP Apps. Skills are not a standalone submission; bundle them in a plugin. Local servers go in a plugin.

OpenAI plugin directory for ChatGPT and Codex (https://developers.openai.com/plugins/deploy/submission, https://developers.openai.com/plugins/plugin-guidelines, https://developers.openai.com/plugins/deploy/app-review)
- A ZIP of the plugin, submitted from a verified developer identity (individual or business) by an organization owner or someone with Apps Management Write.
- Public HTTPS MCP server, not a local or test endpoint.
- Manifest listing fields: `displayName` (30), `shortDescription` (30), `longDescription` (4000), `category`, `websiteURL`, `supportURL`, `privacyPolicyURL`, `termsOfServiceURL` (all four required for an MCP plugin), up to three `defaultPrompt` (128 each), `brandColor`, `logo` and `composerIcon`.
- Icons: PNG, JPEG, WebP or SVG, square, at least 48 by 48, at most 4096 px raster, at most 5 MiB.
- Privacy policy must state the categories of personal data collected, purposes, recipients, retention and user controls, and must disclose metadata such as IP addresses and query patterns if collected (guidelines 4.1 to 4.3). Needs five positive and three negative test cases and a video walkthrough.
- Skills are scanned automatically. Review time is not published.

## 7. What this means for the privacy and terms pages

Live pages (200 on 28 Nov 2026): https://cubesatclass.org/privacy/ and https://cubesatclass.org/terms/. They name the operator ("CubeSat Classroom is a volunteer project by hi-kd.") and use hello@cubesat.club for privacy requests. They do not yet describe the connector. Claude, OpenAI and Cursor each ask the privacy policy to cover collection, use, retention and contact, and OpenAI also wants IP and query metadata disclosed. A follow-up PR adds a "Real-time intelligence and the learning connector" section to both pages and a `/support/` page. It is not merged.

## Addendum, 28 Nov 2026: what the xAI form page says about names
Read from https://x.ai/bot/marketplace/submit-a-plugin. The fields "First Name *" and "Last Name *" are both marked required, plain text, 40 characters each, with no pattern. The page says nothing about legal names or identity checks, and the form's own text is "Distribute your plugin or MCP server to Grok (coming soon), Grok Bot, and Cursor users." Any server-side check is not visible from the page. The listing uses First `hi`, Last `kd`.
