# CubeSat Classroom: store listing package

Everything needed to list the CubeSat Classroom connector, plugin and skill in plugin stores, with Grok first. Plain copy for ages 13 and up. It says real-time intelligence, never AI or SI. **Nothing here has been submitted or deployed.** The owner presses submit.

The connector, plugin and skill themselves are built in other PRs (`mcp/`, `mcp/plugin/cubesat-class/`). This folder only holds the listing.

| File | What it is |
| --- | --- |
| [REQUIREMENTS.md](REQUIREMENTS.md) | The real requirements for Grok (three official paths), Cursor, Claude and OpenAI, with source URLs |
| [listing.json](listing.json) | Single source for names, descriptions, URLs, categories, keywords, support contact |
| [forms/](forms) | Paste-ready values for each store form, generated from `listing.json` |
| [assets/](assets) | Icon as SVG and PNG at 1024, 512, 256, 128 and 48 px, in the site's navy plate style, plus five screenshots at 1600 by 1000 |
| [grok/](grok) | Fallback drafts of `plugin.json`, `.mcp.json` and the Grok catalog entry, and `dry-run.sh`, which runs xAI's own catalog checks |
| [TESTING.md](TESTING.md) | Five positive and three negative test cases, for every form that asks |
| [INSTALL-NOW.md](INSTALL-NOW.md) | Official ways to use it today with no review |
| [scripts/](scripts) | `check-listing.mjs` (limits and wording), `build-forms.mjs` |

Check it: `node plugin/store/scripts/check-listing.mjs --live`. Rebuild forms: `node plugin/store/scripts/build-forms.mjs`. Dry run the Grok catalog checks (about 90 seconds, local only): `bash plugin/store/grok/dry-run.sh`.

## Listing at a glance

- Name: CubeSat Classroom. Plugin id: `cubesat-class`.
- Short description: Learn satellites and radio.
- One-liner: Search and cite CubeSat Classroom lessons, quests, the glossary, games and parts lists. Read-only, free, no sign-in, for learners 13 and up.
- Category: education for Grok (free text), Education and Reference proposed for Claude, Education for OpenAI. Confirm against each dashboard.
- Keywords (brand-scoped on purpose): cubesat classroom, cubesatclass, cubesatclass.org, cubesat class. Domains: cubesatclass.org, cubesat.club.
- Homepage https://cubesatclass.org/ . Privacy https://cubesatclass.org/privacy/ . Terms https://cubesatclass.org/terms/ .
- Support: hello@cubesat.club (the owner's choice, 28 Nov). Support page https://cubesatclass.org/support/ comes with the follow-up PR; the GitHub issues page is the fallback.
- Operator wording: "CubeSat Classroom is a volunteer project by hi-kd." No company, no full name.

## Checklist

Done
- [x] Official requirements found for Grok, Cursor, Claude and OpenAI, with sources
- [x] #133 (operator wording) merged and live: privacy and terms return 200 and say "a volunteer project by hi-kd" with hello@cubesat.club
- [x] Listing copy, within every store's limits (checked by script)
- [x] Icon in all required shapes; five screenshots made from real tool output
- [x] Grok manifest, `.mcp.json` and catalog entry drafts; xAI's own `validate-catalog.py` and `generate-plugin-index.py --check` pass on a local copy
- [x] Test cases for all three directories

Needs the MCP and plugin PRs (other worker)
- [ ] Final MCP address. `https://mcp.cubesatclass.org/mcp` is only proposed. The server's path is `/mcp`.
- [ ] `mcp/plugin/cubesat-class/` merged (the MCP worker's PR) with a manifest, `.mcp.json`, the skill, a README that declares the network endpoint and "no credentials", and `assets/logo.svg`. Compare with the drafts in `grok/`.
- [ ] The root `.claude-plugin/marketplace.json` from the MCP worker's PR (Grok Build reads it too)
- [ ] Pin the catalog to the exact #145 merge commit on main: `node scripts/check-pin.mjs` prints it, and `node scripts/check-pin.mjs <sha>` must pass before any form or PR uses it. Then run `bash grok/dry-run.sh <sha>`. Never pin HEAD.

Needs the project owner
- [ ] OK to deploy the MCP Worker and add its address. Nothing is deployed.
- [ ] OK to merge the follow-up PR with the connector clauses and support page
- [x] **Repo owner decided: it stays on `steelhead99x`** (owner, 28 Nov 2026). The risk below remains, so see the mitigation list under it. Original note: xAI's review says a branded plugin sourced from a personal GitHub account "reads as a possible impersonation and will be questioned" and that sourcing from an official org "is the single biggest thing that speeds up review". The repo is `steelhead99x/cubesat-classroom`. 
  Mitigation (also in `listing.json` as `personalAccountMitigation`, and pasted into the xAI PR notes):
  - A clear volunteer, educational description for learners 13 and up.
  - hi-kd as the submitter, the same wording as the site.
  - hello@cubesat.club as the contact.
  - cubesatclass.org links to the repo and the repo README links back, so the domain and the repo vouch for each other.
  - Open licence, public source, no credentials, read-only tools.
  - No claim of an official partnership.
  If xAI still asks for an org, the fallback is to create one (for example `cubesatclass`) and publish `mcp/plugin/cubesat-class/` there.
- [ ] Press submit on each form: the xAI form (https://x.ai/bot/marketplace/submit-a-plugin), the Cursor form (https://cursor.com/marketplace/publish), and, if wanted, the Claude and OpenAI portals. Open the xAI PR (a pull request on someone else's repo) or give the maintainer a go-ahead to open it.
- [x] Name on the xAI form: "hi-kd", entered as First `hi`, Last `kd` (both fields are required). Still needed: a Cursor account for the publisher identity check. The form is private to xAI. The public pages stay on "hi-kd".
- [ ] Confirm the organization handle `cubesatclass` is free on the xAI form.

Blocked until the endpoint is live
- [ ] The "tested locally and in-app" checkbox on the xAI form: run TESTING.md against the deployed address first
- [ ] Video walkthrough (OpenAI only)
- [ ] `check-listing.mjs --live` shows the MCP address answering

## Timeline

Today is Saturday 28 Nov (Pacific).

| When | What | Who |
| --- | --- | --- |
| Sat 28 Nov | Package and this PR ready for review. #133 live. | done |
| Sun 29 to Mon 30 Nov | MCP and plugin PRs merged. The owner decides the repo owner and the deploy OK. Follow-up PR merged and deployed. | other worker, owner |
| Mon 30 Nov | Deploy the MCP Worker, add the custom domain, run TESTING.md, rerun `check-listing.mjs --live`. | maintainer, with the owner's OK |
| Mon 30 Nov to Tue 1 Dec | **Usable in Grok**: add by URL in Grok Bot and on grok.com, and by marketplace repo in Grok Build. No review. | anyone |
| Tue 1 Dec | The owner submits the xAI form and the Cursor form. Plugin PR to xai-org/plugin-marketplace is opened if he wants it. | owner |
| Wed 2 to Fri 4 Dec | Wait for review. | xAI, Cursor |

Honest expectation for "in a Grok plugin store this week": **possible, not likely, and not in our hands.** xAI publishes no review time. From public data on 28 Nov: xai-org/plugin-marketplace has at least 1,000 open pull requests, going back to 23 Sep or earlier; the last third-party plugin added there was merged on 30 Oct (#1629); earlier third-party adds took 5 to 18 days, and some took 42 to 58. The form's queue is not visible. The reliable "this week" outcome is the no-review install paths above, with a clean listing ready the moment a reviewer looks.
