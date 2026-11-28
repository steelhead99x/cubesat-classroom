# [S] Rework Hold the Point into a physics control game

## Goal

`/games/hold-the-point/` is a physics control game, not a lesson page with Left/Coast/Right buttons and a small diagram. The player feels inertia, overshoot and wheel saturation in the first ten seconds, and must hold the CubeSat inside 8° during a contact window. Sound is muted by default. The MoQ class room and solo fallback stay.

## Plan

1. Keep the attitude model in `site/src/games/hold-the-point/logic.mjs` honest, with tests in `site/tests/hold-the-point.test.mjs`. Sources (checked 28 Nov 2026):
   - Inertia: a 1U of about 1.33 kg, 0.1 m on a side, has I ≈ m a² / 6 = 0.0022 kg·m² about a principal axis. The model uses 0.0022 kg·m².
   - Wheel: small 1U reaction wheels typically store 1–10 mN·m·s (for example CubeSpace CubeWheel-class units). The model uses 3.2 mN·m·s and 0.35 mN·m of command torque, in that family.
   - Limit: 8° is a mid-range communications pointing budget (many CubeSat UHF/S-band specs sit between about 5° and 10°; a camera or tight S-band feed can be narrower).
2. Command is analog from −1 to 1. The player can hold the left or right side of the stage (or the buttons / arrow keys) to apply torque. Over-holding still saturates the wheel.
3. The stage comes first (16:10, min-height 16 rem) with a close CubeSat, a visible spinning wheel, an 8° cone and a contact-window cue. HUD sits on the canvas. Level chips stay hidden until Levels is pressed.
4. WebAudio (`feel.ts`) is muted by default, with a Muted/Sound toggle and the M key. Short `navigator.vibrate` pulses on contact open, a good hold, and saturation.
5. Keep `net.ts`, the token allowlist, 44 px taps, low CLS, and the solo fallback. Do not edit `.github/workflows`. Do not merge or deploy this pull request automatically.

### How to check

- [ ] `npm test` in `site/` reports a passing `hold-the-point` test file, and `npm run build` completes.
- [ ] At 360 px and 1280 px the pointing stage is visible without a level-list wall, reserved height does not jump, and layout shift stays close to 0 (well under 0.1). Game controls are at least 44 px tall.
- [ ] Settle can still be won by driving the error in and coasting. Leaving the wheel idle on the strong-disturbance level still misses the hold time. Filling the wheel still drops torque in that direction.
- [ ] Sound starts muted. Play with others still asks `/api/games/moq-token` and stays playable on a 503.
- [ ] Before/after screenshots are under `/workspace/cubesat/games-rework/`. `quest --root . check` exits 0, and the pull request was not merged automatically.
