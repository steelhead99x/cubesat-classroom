# [S] Add the Hold the Point attitude-control game

## Goal

The public site has a new solo browser game at `/games/hold-the-point/` that teaches reaction-wheel pointing and saturation. It is listed on the Games page and in Play & learn, has a lesson in the quest collection, and ships with tests for the game rules.

## Plan

1. Add pure game rules in `site/src/games/hold-the-point/logic.mjs` (pointing error, wheel momentum, disturbance torque, contact window and hold time) and a `node:test` file that exercises those rules.
1b. Add a class room over MoQ in `site/src/games/hold-the-point/net.ts`, using the same `POST /api/games/moq-token` flow, `@moq/net` and the MoQ.pro relay as Catch the Pass. Register `hold-the-point` in `site/src/games-token.mjs`. Without a token the game still plays alone.
2. Add the game page, how-to steps, and a DOM/SVG player in `site/src/pages/games/hold-the-point.astro` and `site/src/games/hold-the-point/`. Follow the existing Catch the Pass chrome: crumbs, 44px taps, reserved stage height, `aria-live` status, and a classroom note that this is a desk model.
3. List the game on `site/src/pages/games/index.astro`, in `site/src/components/PlayLearn.astro`, in the sitemap, and with a mission patch in `site/src/games/patches.mjs`.
4. Add the student lesson `site/src/content/quests/hold-the-point.md` (order 12 on this branch, off current main; later game PRs will need the order renumbered) and a row in this log’s browser table.
5. Rebuild the static site (`npm test` and `npm run build` in `site/`). `docs/` was rebuilt with `npm run build:github`. Other open game pull requests edit the same list page, Play & learn, sitemap, patches, `quest/README.md` and `docs/`. Whichever merges later needs a rebase and that rebuild run again. Do not merge or deploy this pull request automatically.
6. Do not add or modify `.github/workflows`.

### How to check
- [ ] Pressing **Play with others** asks `/api/games/moq-token` for this game and, when the relay is configured, publishes a station track. When the token endpoint answers 503, the game stays playable on this computer.

- [ ] `npm test` in `site/` reports a passing `hold-the-point` test file, and `npm run build` completes.
- [ ] At 360px and 1280px, `/games/hold-the-point/` has a reserved stage (no jumpy height) and layout shift stays close to 0 (well under 0.1). Taps on the game controls are at least 44px tall.
- [ ] Level 1 can be finished by driving the error in and then coasting. Leaving the wheel idle on **Don’t fill the wheel** misses the hold time. A full wheel ignores more torque in that direction.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
