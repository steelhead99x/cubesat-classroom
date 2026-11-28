# [S] Add the Read the Beacon telemetry game

## Goal

The public site has a new solo browser game at `/games/read-the-beacon/` that teaches a compact beacon frame and a CRC-8 check. It is listed on the Games page and in Play & learn, has a lesson in the quest collection, and ships with tests for the game rules.

## Plan

1. Add pure game rules in `site/src/games/read-the-beacon/logic.mjs` (frame layout, CRC-8/SMBUS, bit flips, retransmit and nibble repair) and a `node:test` file that exercises those rules.
1b. Add a class room over MoQ in `site/src/games/read-the-beacon/net.ts`, using the same `POST /api/games/moq-token` flow, `@moq/net` and the MoQ.pro relay as Catch the Pass. Register `read-the-beacon` in `site/src/games-token.mjs`. Without a token the game still plays alone.
2. Add the game page, how-to steps, and a DOM/SVG player in `site/src/pages/games/read-the-beacon.astro` and `site/src/games/read-the-beacon/`. Follow the existing Catch the Pass chrome: crumbs, 44px taps, reserved stage height, `aria-live` status, and a classroom note that this is a desk model.
3. List the game on `site/src/pages/games/index.astro`, in `site/src/components/PlayLearn.astro`, in the sitemap, and with a mission patch in `site/src/games/patches.mjs`.
4. Add the student lesson `site/src/content/quests/read-the-beacon.md`. On this branch, off current `main` (which already includes #129), the lesson `order` is 12 so the no-gap test passes. After #128, #130 and #131 land, rebase this pull request and set the order to 15. If #132 (Pick the Orbit) lands first, rebase after that too and keep the 15/16 sequence. Also rewrite `docs/` with `npm run build:github`.
5. Rebuild the static site (`npm test` and `npm run build` in `site/`). Do not merge or deploy this pull request automatically.
6. Do not add or modify `.github/workflows`.

### How to check
- [ ] Pressing **Play with others** asks `/api/games/moq-token` for this game and, when the relay is configured, publishes a station track. When the token endpoint answers 503, the game stays playable on this computer.

- [ ] `npm test` in `site/` reports a passing `read-the-beacon` test file, and `npm run build` completes.
- [ ] At 360px and 1280px, `/games/read-the-beacon/` has a reserved stage (no jumpy height) and layout shift stays close to 0 (well under 0.1). Taps on the game controls are at least 44px tall.
- [ ] Level 1 can be finished by accepting clean frames. A flipped bit is rejected until a retransmit or a nibble repair makes the CRC pass. Skipping every bad frame on **A noisy pass** misses the goal.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
