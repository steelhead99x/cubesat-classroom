# [S] Say real-time intelligence on the site

## Goal

Site copy outside the games says "real-time intelligence" where it used to say SI or AI, following Kyle's wording decision of 28 Nov 2026. It is used naturally and not on every line: where the sentence already makes it clear, it says "assistant" or "these tools". The quest guide's system prompt matches `AGENTS.md`: it says it is a real-time intelligence agent if asked.

## Plan

1. Update visible copy in the open-source, plans, privacy, support and terms pages, the home page link, QuestGuide and QuickStart, plus the quest guide system prompt in `site/src/worker.mjs`.
2. Keep the names of other projects' policy documents, such as "AI policy" or "AI-Assisted Contributions Policy", because those are their titles.
3. Leave ids, file names and tool names alone. Leave `site/src/games` and the five game lessons to the game rework PRs, and leave `mcp/` to its own PR.
4. Rebuild `docs/` with `npm run build:github`.

### Check your work

- [ ] `git grep -nwE 'SI|AI' site/src` finds only the game folders, the five game lessons and other projects' policy titles.
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`, and `quest --root . check` passes.
- [ ] Nothing merges or deploys without Kyle's OK.
