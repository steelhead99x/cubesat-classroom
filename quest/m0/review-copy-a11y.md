# [S] Review fixes: Catch the Pass keeps focus on load, the audit follows today's games, and copy rules get a test

## Goal

Findings from the full code review of main (29 Nov 2026) are fixed and guarded:

- Catch the Pass starts its first mission on its own, but that also moved focus to the sky canvas and scrolled to it, so the first Tab skipped the skip link and header (WCAG 2.4.3). It now starts without moving focus or scrolling; pressing Start or Enter still focuses the sky.
- `npm run audit:a11y` still expected the old first-visit cards (Rockoon's main menu, Catch the Pass's how-to), so its game playthroughs always timed out. It now starts from today's first screens and checks the paused state.
- `hardware/DESIGN-GUIDE.md` and three older quests used the old AI/SI wording. They now follow the house rule, and a test checks published copy: "real-time intelligence", never AI or SI; no company or full name for the operator; no [BRACKETED] placeholders on pages.

## Plan

1. In `site/src/games/catch-the-pass/game.ts`, start quietly from `ready()` (no `canvas.focus`, no `bringIntoView`).
2. In `site/scripts/a11y-audit.mjs`, give each game a `first` selector for its opening screen and keep the pause step.
3. Reword `hardware/DESIGN-GUIDE.md`, `quest/m0/phone-header-taps-si.md`, `quest/m0/connector-privacy-and-support.md` and `quest/m0/plugin-store-listing.md`.
4. Add `site/tests/copy-rules.test.mjs`. Do not touch game layout CSS, the header or footer, or Pick the Orbit (the mobile work owns those). Do not add or modify `.github/workflows`.

### How to check

- [ ] `npm test` in `site/` passes, including `copy-rules.test.mjs`.
- [ ] `npm run build && npm run audit:a11y` no longer reports "the first Tab goes to button Fast SF7" for `/games/catch-the-pass/`, and neither game playthrough times out.
- [ ] On `/games/catch-the-pass/`, the pass starts on load and the first Tab reaches the skip link.
- [ ] `quest --root . check` exits 0.
