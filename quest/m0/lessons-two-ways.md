# [S] Show both ways through a lesson: click through or with a real-time intelligence tutor

## Goal

Every lesson page offers two ways through it. **Click through** works with no model: each step is a checkbox, Back and Next move through the steps, a final "My notes pass this check" box closes the lesson, and progress is saved in this browser only. **With a real-time intelligence tutor** gives a copy-paste prompt for a tool that has the CubeSat Class MCP installed. `/quests/` opens with a short how-to for both and one example tutor session, labelled as an example.

## Plan

1. Add `site/src/lib/lesson-ways.mjs` with the tutor prompt, the MCP setup link and the progress record (pure functions), and `site/tests/lesson-ways.test.mjs`.
2. Add `LessonRunner.astro` (click through) and `LessonSi.astro` (tutor prompt) and use them on `site/src/pages/quests/[id].astro`. Every step stays rendered at full height, so moving between steps never shifts the layout. Click through shows first on every visit.
3. Add `LessonWaysHowTo.astro` at the top of `/quests/`, and a per-lesson progress line ("Done" or "2 of 4 steps") read from this browser only.
4. Store only `cubesat.steps.<lesson>.<level>` with step numbers. No names, no accounts, nothing sent anywhere.
5. Link to the MCP setup steps in `mcp/README.md#install` from the MCP pull request. Do not edit `mcp/`.

### How to check
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`; `npm run audit:a11y` reports nothing on `/quests/` pages.
- [ ] At 360px and 1280px, CLS on `/quests/` and a lesson page stays under 0.01, and every button and step row is at least 44px tall.
- [ ] Next, Back, the step checkboxes and the check box work with the keyboard, and progress survives a reload.
- [ ] The prompt names `get_lesson`, the lesson id and level, and asks the tutor not to request personal details. Pages say real-time intelligence, never AI or SI.
- [ ] `quest --root . check` exits 0. Not merged or deployed without Kyle's OK.
