# [S] Hold the Point lets go when you let go

## Goal

In Hold the Point, the wheel torque stops the moment the player stops holding, however the hold ends: lifting the finger, dragging off the stage, the browser cancelling the touch, or switching away from the window.

## Plan

1. Review finding M3 (main at `470e02e`): pointer capture was set on `ev.target`, a child of the stage `<svg>` that is replaced every frame. The capture was lost with it, so a release off the stage never reached the `<svg>` and torque stayed on. Reproduced live at 360 px and 1280 px: the wheel kept filling after release, and after a window blur.
2. Add `site/src/games/hold-the-point/input.mjs` (`bindStageHold`). It captures on the persistent `<svg>` and calls one release path on `pointerup`, `pointercancel`, `lostpointercapture`, window `blur` and the tab going hidden. In `game.ts`, the release zeroes the command and clears held keys.
3. Keep the MoQ class room and solo fallback. Do not edit `.github/workflows`.

### How to check

- [ ] `node --test tests/hold-the-point.test.mjs` passes, including `pointer capture sits on the persistent stage, not the pressed child` and `pointerup`, `pointercancel`, `lostpointercapture`, `blur` and `visibilitychange` each `zeroes the torque`.
- [ ] In a browser at 360 px and 1280 px, holding on the stage and releasing off it, or blurring the window mid-hold, leaves the wheel bar still.
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`. `quest --root . check` exits 0.
