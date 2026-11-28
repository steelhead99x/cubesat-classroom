# [S] Add the Pick the Orbit mission game

## Goal

The public site has a new solo browser game at `/games/pick-the-orbit/` that teaches how circular-orbit altitude and inclination set period, eclipse fraction and ground coverage. It is listed on the Games page and in Play & learn, has a lesson in the quest collection, and ships with tests for the game rules.

## Plan

1. Add pure game rules in `site/src/games/pick-the-orbit/logic.mjs` (circular period, beta-zero eclipse fraction, passes per day, mission fit) and a `node:test` file that exercises those rules.
1b. Add a class room over MoQ in `site/src/games/pick-the-orbit/net.ts`, using the same `POST /api/games/moq-token` flow, `@moq/net` and the MoQ.pro relay as Catch the Pass. Register `pick-the-orbit` in `site/src/games-token.mjs`. Without a token the game still plays alone.
2. Add the game page, how-to steps, and a DOM/SVG player in `site/src/pages/games/pick-the-orbit.astro` and `site/src/games/pick-the-orbit/`. Follow the existing Catch the Pass chrome: crumbs, 44px taps, reserved stage height, `aria-live` status, and a classroom note that this is a desk model.
3. List the game on `site/src/pages/games/index.astro`, in `site/src/components/PlayLearn.astro`, in the sitemap, and with a mission patch in `site/src/games/patches.mjs`.
4. Add the student lesson `site/src/content/quests/pick-the-orbit.md`. On this branch, off current `main` (which already includes #129), the lesson `order` is 12 so the no-gap test passes. After #128, #130, #131 and #132 land, rebase this pull request and set the order to 16. Also rewrite `docs/` with `npm run build:github`.
5. Rebuild the static site (`npm test` and `npm run build` in `site/`). Do not merge or deploy this pull request automatically.
6. Do not add or modify `.github/workflows`.

### How to check
- [ ] Pressing **Play with others** asks `/api/games/moq-token` for this game and, when the relay is configured, publishes a station track. When the token endpoint answers 503, the game stays playable on this computer.

- [ ] `npm test` in `site/` reports a passing `pick-the-orbit` test file, and `npm run build` completes.
- [ ] At 360px and 1280px, `/games/pick-the-orbit/` has a reserved stage (no jumpy height) and layout shift stays close to 0 (well under 0.1). Taps on the game controls, including the sliders, are at least 44px tall.
- [ ] Level 1 can be finished by lowering the altitude until there are at least 15 passes a day. See the poles needs both a high inclination and a high enough altitude. Meet the station accepts an ISS-like orbit and rejects a polar high orbit. Power and coverage needs mid-latitude coverage and a short enough eclipse.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
