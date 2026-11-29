# [S] Cap full-screen game washes at three a second and honour reduced motion

## Goal

No game can wash the whole screen more than three times a second, however fast events arrive, and none does when the player asks for reduced motion (WCAG 2.3.1, three flashes or below). The review of main found Read the Beacon starting a red or green full-screen wash on every key press and every missed frame, with no rate cap and no reduced-motion check, so mashing keys could exceed three a second. The shared field-game frame (Recovery Clock, Balloon Watch, Swarm Count) had no rate cap either. The washes were already faint, under the WCAG luminance and red thresholds, so this is defence in depth.

## Plan

1. Add `site/src/games/flash-guard.mjs`: `flashGuard()` returns `allow(now, reduced)` with a 340 ms minimum gap.
2. In `site/src/games/read-the-beacon/game.ts`, set the wash only through `washWith`, which asks the guard and passes `reduced.matches`.
3. In `site/src/games/field-kit.ts`, make `flash(color)` ask the guard.
4. Add `site/tests/flash-guard.test.mjs`. Do not touch game layout CSS, the header or footer, or Pick the Orbit (the mobile work owns those). Do not add or modify `.github/workflows`.

### How to check

- [ ] `npm test` in `site/` passes, including `flash-guard.test.mjs`: an event every 16 ms for 5 s starts at most three washes in any 1 s window, and none with reduced motion.
- [ ] Read the Beacon has no direct `flash = { color: ... }` assignment left; `field-kit.ts` `flash()` goes through the guard.
- [ ] On `/games/read-the-beacon/`, pressing keys rapidly during a pass shows at most three washes a second; with reduced motion on, none.
- [ ] `npm run build` completes and `quest --root . check` exits 0.
