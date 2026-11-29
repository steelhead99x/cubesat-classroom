#!/usr/bin/env node
// Writes forms/*.md from listing.json so every store gets the same words. Run after editing listing.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = JSON.parse(fs.readFileSync(path.join(root, 'listing.json'), 'utf8'));
const logoUrl = 'https://raw.githubusercontent.com/steelhead99x/cubesat-classroom/main/plugin/store/assets/logo-512.png';
const n = s => [...s].length;
const row = (field, value, limit) => `| ${field} | ${String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ⏎ ')} | ${limit ? `${n(value)} / ${limit}` : ''} |`;
const head = '| Field | Value to paste | Length |\n| --- | --- | --- |';
const out = (name, text) => { fs.mkdirSync(path.join(root, 'forms'), { recursive: true }); fs.writeFileSync(path.join(root, 'forms', name), text.trimStart() + '\n'); };
const warn = `> Generated from \`listing.json\` by \`scripts/build-forms.mjs\`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.\n> The MCP address is **${L.mcpUrlStatus}**`;

out('grok-submit-form.md', `
# Grok Bot, Grok and Cursor listing form

Form: https://x.ai/bot/marketplace/submit-a-plugin (fields and limits read from the live page on 28 Nov 2026). Terms: [Cursor Marketplace Publisher Terms](https://cursor.com/marketplace-publisher-terms).

${warn}

${head}
${row('First Name', L.submitter.firstName, 40)}
${row('Last Name', L.submitter.lastName, 40)}
${row('Work Email', L.supportEmail, 254)}
${row('Organization Name', L.organizationName, 100)}
${row('Organization Handle', L.organizationHandle, 40)}
${row('Website URL (optional)', L.homepage, 200)}
${row('Logotype URL', logoUrl, 200)}
| Where do you want to be listed? | Tick **Grok Bot** and **Cursor**. **Grok** is marked "coming soon"; tick it too if the box is enabled. | |
${row('MCP Server URL or Public GitHub Repository', L.mcpUrl, 200)}
${row('Brief Description', L.briefDescription, 600)}
${row('Testing Instructions', L.testingInstructions, 600)}
| Checkbox: "I've tested this plugin locally and in-app and confirmed it works as expected" | Tick only after the steps in [TESTING.md](../TESTING.md) have been run against the deployed address. | |

Notes
- The form has no field for screenshots, a privacy policy, terms or categories. Those live in the plugin and on the site.
- Use the repository URL instead of the MCP address if the endpoint is not yet live: \`${L.repo}\`. The repository has no \`mcp/plugin/cubesat-class\` folder until the connector PR merges.
- The logo must be 1:1 with a background plate. \`assets/logo-512.png\` is a navy square plate with the site mark.
- The organization handle must be unique. Check it is free before submitting.
- First and last name are both required (text, 40 characters each). We use \`${L.submitter.firstName}\` and \`${L.submitter.lastName}\` for "hi-kd". The form is private to xAI.
- The repo is on a personal account. xAI's review may question that. Say this in the brief or in a reply: ${L.personalAccountMitigation[0]} ${L.personalAccountMitigation[1]}
`);

out('grok-marketplace-pr.md', `
# Pull request to xai-org/plugin-marketplace (Grok Build catalog)

Repo: https://github.com/xai-org/plugin-marketplace. Process: its [CONTRIBUTING.md](https://github.com/xai-org/plugin-marketplace/blob/main/CONTRIBUTING.md) and [README.md](https://github.com/xai-org/plugin-marketplace/blob/main/README.md).

${warn}

1. Fork the repo. Branch from \`main\`.
2. Pin the plugin commit: the exact merge commit of #145, which added \`${L.pluginPathInRepo}\`. Get it with \`node plugin/store/scripts/check-pin.mjs\`, then check it with \`node plugin/store/scripts/check-pin.mjs <sha>\`. Do not use HEAD: only that commit has been checked. Submit only if the check passes.
3. Append \`grok/marketplace-entry.json\` to \`plugins\` in \`.grok-plugin/marketplace.json\`, with that SHA in \`source.sha\`.
4. \`python3 scripts/generate-plugin-index.py\`, then \`python3 scripts/validate-catalog.py\`, then \`python3 scripts/generate-plugin-index.py --check\`. \`bash grok/dry-run.sh <sha>\` runs check-pin.mjs first, then all three against a throwaway clone, using the pinned commit.
5. Open the PR with the template. Suggested answers:

- Plugin name: ${L.id}
- Type: remote source (path \`${L.pluginPathInRepo}\` in the repo)
- Homepage: ${L.homepage}
- Own or right to distribute: yes, ${L.operator}. Licence ${L.license}.
- Source repo under an official org: **no.** The repo stays on the personal account steelhead99x (owner's decision). Paste this mitigation into the PR notes:
${L.personalAccountMitigation.map(x => '  - ' + x).join('\n')}
- Security: no \`curl | bash\`, no downloads, no secrets, no hooks. One remote MCP server over HTTPS with no credentials.
- Network endpoints: ${L.mcpUrl} (read-only, serves published cubesatclass.org content).
- Credentials needed: none.
`);

out('cursor-publish.md', `
# Cursor Marketplace (also feeds Grok Bot's Connect apps)

Submit at https://cursor.com/marketplace/publish. Docs: https://cursor.com/docs/plugins/building (section "Submitting a plugin").

${warn}

| What | Value |
| --- | --- |
| Repository link | ${L.repo} (public). Cursor reads \`plugin.json\` at the repo root or \`.cursor-plugin/plugin.json\`. The plugin lives in \`mcp/plugin/cubesat-class\`, so rely on the root marketplace file (multi-plugin repo) and confirm in the form that Cursor finds it; if not, publish the plugin folder as its own repo. |
| Plugin name | ${L.id} (lowercase kebab-case, unique) |
| Description | ${L.oneLiner} |
| Logo | \`assets/logo.svg\` committed in the repo and referenced by relative path |
| Licence | ${L.license} |
| Review | The Cursor team verifies publisher identity and business legitimacy and reviews the code (Publisher Terms 2.2). Re-index is requested after each update (2.1). |
| Support | Publisher provides end-user support (4.4). ${L.supportEmail} |
| Privacy and terms visible to users | ${L.privacyUrl} and ${L.termsUrl} (4.2) |
`);

out('claude-portal.md', `
# Claude connectors directory

Portal: https://claude.ai/directory/manage (any paid Claude plan). Guide: https://claude.com/docs/connectors/building/submission. Policy: https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy.

${warn}

| Portal step | What to enter |
| --- | --- |
| 1 Connection | ${L.mcpUrl} |
| 2 Tools | Syncs from the server. All 12 tools carry a title and readOnlyHint true, destructiveHint false. |
| 3 Listing: name (100) | ${L.displayName} |
| 3 Listing: one-liner (200) | ${L.oneLiner} (${n(L.oneLiner)}) |
| 3 Listing: description (2000) | See below (${n(L.longDescription)}) |
| 3 Listing: categories (1 to 5) | ${L.claudeCategories.join(', ')} (confirm exact titles in the portal) |
| 3 Listing: documentation URL | https://github.com/steelhead99x/cubesat-classroom/tree/main/mcp/plugin/cubesat-class |
| 3 Listing: privacy policy URL | ${L.privacyUrl} |
| 3 Listing: support contact | ${L.supportEmail} |
| 3 Listing: icon | \`assets/logo-512.png\` |
| 4 Use cases | Look up a lesson, quest, glossary term, game or parts list on cubesatclass.org. Reads only. No account needed. |
| 5 Company | ${L.organizationName}, ${L.homepage}. Contact: ${L.supportEmail} |
| 6 Authentication | None. Public read-only data. |
| 7 Data handling | Own content, published on cubesatclass.org. No personal health data. No sponsored content. |
| 8 Test and launch | Run every tool in MCP Inspector or as a custom connector. Do not put credentials in the portal (there are none). |
| 9 Compliance | Seven acknowledgments. Prompt injection: tool text is data in labelled markers. Conversation data: none collected. |

Policy item 3.E asks for at least three working example prompts: see [TESTING.md](../TESTING.md). Item 3.D asks for a test account: none is needed because there is no sign-in.

Description to paste:

\`\`\`
${L.longDescription}
\`\`\`

Escalations: mcp-review@anthropic.com.
`);

out('openai-plugin.md', `
# OpenAI plugin directory (ChatGPT and Codex)

Dashboard: https://platform.openai.com (Plugins, Upload new or existing plugin). Docs: https://developers.openai.com/plugins/deploy/submission and https://developers.openai.com/plugins/plugin-guidelines. This needs a verified developer identity and a ZIP of the plugin. Not part of the Grok task; included because the same plugin targets it.

${warn}

${head}
${row('displayName', L.displayName, 30)}
${row('shortDescription', L.shortDescription, 30)}
${row('longDescription', L.longDescription, 4000)}
${row('developerName', 'hi-kd (CubeSat Classroom)', 80)}
${row('category', L.openaiCategory + ' (pick from the dashboard list)', '')}
${row('websiteURL', L.homepage, 1024)}
${row('supportURL', L.supportUrl, 1024)}
${row('privacyPolicyURL', L.privacyUrl, 1024)}
${row('termsOfServiceURL', L.termsUrl, 1024)}
${row('defaultPrompt', L.defaultPrompts.join(' ⏎ '), '3 x 128')}
${row('brandColor', L.brandColor, '')}
${row('logo and composerIcon', 'assets/logo-512.png (square, 48 to 4096 px, PNG, 5 MiB max)', '')}
${row('keywords', L.keywords.join(', '), '25 max')}

Review needs five positive and three negative test cases and a video walkthrough URL. See [TESTING.md](../TESTING.md).
`);
console.log('forms written');
