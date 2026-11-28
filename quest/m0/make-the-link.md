# [S] Add the Make the Link radio link-budget game

## Goal

The public site has a new solo browser game at `/games/make-the-link/` that teaches a UHF CubeSat link budget during a pass. It is listed on the Games page and in Play & learn, has a lesson in the quest collection, and ships with tests for the game rules.

## Plan

1. Add pure game rules in `site/src/games/make-the-link/logic.mjs` (free-space path loss, received power, SNR, bitrate, antenna gain and packet counts) and a `node:test` file that exercises those rules.
1b. Add a class room over MoQ in `site/src/games/make-the-link/net.ts`, using the same `POST /api/games/moq-token` flow, `@moq/net` and the MoQ.pro relay as Catch the Pass. Register `make-the-link` in `site/src/games-token.mjs`. Without a token the game still plays alone.
2. Add the game page, how-to steps, and a DOM/SVG player in `site/src/pages/games/make-the-link.astro` and `site/src/games/make-the-link/`. Follow the existing Catch the Pass chrome: crumbs, 44px taps, reserved stage height, `aria-live` status, and a classroom note that this is a sped-up desk model.
3. List the game on `site/src/pages/games/index.astro`, in `site/src/components/PlayLearn.astro`, in the sitemap, and with a mission patch in `site/src/games/patches.mjs`.
4. Add the student lesson `site/src/content/quests/make-the-link.md` (order 12 on this branch, off current main; after Keep the Lights On lands this becomes 13) and a row in this log’s browser table.
5. Rebuild the static site (`npm test` and `npm run build` in `site/`). `docs/` was rebuilt with `npm run build:github`. Other open game pull requests edit the same list page, Play & learn, sitemap, patches, `quest/README.md` and `docs/`. Whichever merges later needs a rebase and that rebuild run again. Do not merge or deploy this pull request automatically.
6. Do not add or modify `.github/workflows`.

### How to check
- [ ] Pressing **Play with others** asks `/api/games/moq-token` for this game and, when the relay is configured, publishes a station track. When the token endpoint answers 503, the game stays playable on this computer.

- [ ] `npm test` in `site/` reports a passing `make-the-link` test file, and `npm run build` completes.
- [ ] At 360px and 1280px, `/games/make-the-link/` has a reserved stage (no jumpy height) and layout shift stays close to 0 (well under 0.1). Taps on the game controls are at least 44px tall.
- [ ] Level 1 can be finished on 100 mW and Slow with the dipole. A low pass on 10 mW Fast with a dipole misses the goal. Leaving 1 W on for all of **Power care** is a loss even if the packet count is reached.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
