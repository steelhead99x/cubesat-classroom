# Grok Bot, Grok and Cursor listing form

Form: https://x.ai/bot/marketplace/submit-a-plugin (fields and limits read from the live page on 28 Nov 2026). Terms: [Cursor Marketplace Publisher Terms](https://cursor.com/marketplace-publisher-terms).

> Generated from `listing.json` by `scripts/build-forms.mjs`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.
> The MCP address is **PROPOSED: not live. Confirm the final address with the MCP worker before any form is submitted.**

| Field | Value to paste | Length |
| --- | --- | --- |
| First Name | hi | 2 / 40 |
| Last Name | kd | 2 / 40 |
| Work Email | hello@cubesat.club | 18 / 254 |
| Organization Name | CubeSat Classroom | 17 / 100 |
| Organization Handle | cubesatclass | 12 / 40 |
| Website URL (optional) | https://cubesatclass.org/ | 25 / 200 |
| Logotype URL | https://raw.githubusercontent.com/steelhead99x/cubesat-classroom/main/plugin/store/assets/logo-512.png | 102 / 200 |
| Where do you want to be listed? | Tick **Grok Bot** and **Cursor**. **Grok** is marked "coming soon"; tick it too if the box is enabled. | |
| MCP Server URL or Public GitHub Repository | https://mcp.cubesatclass.org/mcp | 32 / 200 |
| Brief Description | Read-only learning tools for CubeSat Classroom, a free volunteer space lab for learners 13 and up. A real-time intelligence assistant can search and cite cubesatclass.org lessons, quests, the glossary, games and printable hardware parts lists, explain a concept at beginner, intermediate or professional level, and quiz you on it. It never writes data, controls hardware, asks for an account or collects student details. Every answer links to the cubesatclass.org page it came from. | 482 / 600 |
| Testing Instructions | No account or key needed. Add https://mcp.cubesatclass.org/mcp as a remote MCP server (Streamable HTTP, no auth), or install the plugin from the GitHub repo. Try: (1) "Search CubeSat Classroom for Doppler shift" -> search_docs returns the Follow the Doppler shift quest with cubesatclass.org links. (2) "Explain a downlink for a beginner" -> explain_concept cites /wiki/downlink/. (3) "How do I play Catch the Pass?" -> game_info. (4) "Which parts do I print?" -> parts_list. All tools are read-only. More steps: plugin/store/TESTING.md in the repo. | 549 / 600 |
| Checkbox: "I've tested this plugin locally and in-app and confirmed it works as expected" | Tick only after the steps in [TESTING.md](../TESTING.md) have been run against the deployed address. | |

Notes
- The form has no field for screenshots, a privacy policy, terms or categories. Those live in the plugin and on the site.
- Use the repository URL instead of the MCP address if the endpoint is not yet live: `https://github.com/steelhead99x/cubesat-classroom`. The repository has no `mcp/plugin/cubesat-class` folder until the connector PR merges.
- The logo must be 1:1 with a background plate. `assets/logo-512.png` is a navy square plate with the site mark.
- The organization handle must be unique. Check it is free before submitting.
- First and last name are both required (text, 40 characters each). We use `hi` and `kd` for "hi-kd". The form is private to xAI.
- The repo is on a personal account. xAI's review may question that. Say this in the brief or in a reply: Plain description in the form and PR: a free, volunteer, educational project for learners 13 and up. Not a company product. Submitter named as hi-kd, the same operator wording as the site: "CubeSat Classroom is a volunteer project by hi-kd."

