# [S] Make the Link aims where you point

## Goal

In Make the Link, the antenna aims exactly where the player taps or drags on the sky, at every screen size. The pointer uses the same transform as the drawing.

## Plan

1. Review finding M2 (main at `470e02e`): the drawing puts the pass at SVG x = 40 to 600, but the pointer mapped the full stage width to −90° to +90°. That aimed up to 11.25° off, which is most of a 12° dish beam. Measured live at 360 px and 1280 px: up to 10° off at the pass ends.
2. In `site/src/games/make-the-link/logic.mjs`, add `skyX()` and its inverse `aimFromSkyX()`, plus `invertMatrix()` and `applyMatrix()`. In `game.ts`, the drawing uses `skyX()`, and the pointer converts client pixels to SVG units with the inverse of `svg.getScreenCTM()`, then applies `aimFromSkyX()`.
3. Capture the pointer on the persistent `<svg>`, not on a child that is redrawn every frame.
4. Keep the MoQ class room and solo fallback. Do not edit `.github/workflows`.

### How to check

- [ ] `node --test tests/make-the-link.test.mjs` passes, including `pointer aim round-trips through the screen CTM within 0.1°`.
- [ ] In a browser at 360 px and 1280 px, pressing on the drawn pass at −80°, −45°, 0°, 30° and 75° aims within 0.1°.
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`. `quest --root . check` exits 0.
