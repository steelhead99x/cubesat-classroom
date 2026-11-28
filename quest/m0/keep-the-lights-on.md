# [S] Rework Keep the Lights On into a real-time power-juggle

## Goal

`/games/keep-the-lights-on/` is a real-time juggling game, not a lesson page with a small diagram. The player feels a 1U power budget in the first ten seconds: a 2.4 W face, a 20 Wh pack that starts at 40%, eclipse, and radio contacts that only count when a ground station is in view. Sound is muted by default. The MoQ class room and solo fallback stay.

## Plan

1. Keep the rules in `site/src/games/keep-the-lights-on/logic.mjs` honest to flown 1U hardware, with tests in `site/tests/keep-the-lights-on.test.mjs`. Sources (checked 28 Nov 2026):
   - Solar: EnduroSat 1U Solar Panel User Manual Rev 1.4 — two CESI CTJ30 cells, “up to 2.4 Watts in LEO per panel.” Used as sun-pointing input when the model is sunlit.
   - Battery: Clyde Space CS-1UEPS2-20 user manual (USM-0001, 21 Jul 2010) and AAC Clyde Space STARBUCK-NANO-PICO — integrated 1U pack of 20 Wh. The run starts at 40% so the window feels like mid-ops. Safe mode trips at 20% state of charge, in line with typical 1U EPS undervoltage practice (the same Clyde Space manual also lists a conservative 20% recommended depth of discharge for cycle life).
   - Radio: about 3 W on the bus for a 1 W-class UHF transmitter, a common 1U transceiver draw. Beacon 0.25 W, camera 1.6 W, computer 0.55 W.
   - Orbit: a 400 km, 51.6° ISS-class orbit has a period of about 92.5 min; the game uses a round 90 min so a class can do the arithmetic, played in 45 seconds.
2. Contacts only count while the CubeSat is in a published ground-station window. Leaving the 3 W radio on in a long eclipse still drains the pack into safe mode or a loss.
3. The stage comes first (16:10, min-height 16 rem). The player sees Earth, the terminator, the 1U, and incoming station arcs. HUD sits on the canvas. Level chips hide while a run is in play. First visit shows a short start card, not a wall of steps.
4. WebAudio (`feel.ts`) is muted by default, with a Muted/Sound toggle and the M key. `navigator.vibrate` pulses on contacts, photos, eclipse and safe mode.
5. Keep `net.ts`, the token allowlist, 44 px taps, low CLS, and the solo fallback. Do not edit `.github/workflows`. Do not merge or deploy this pull request automatically.

### How to check

- [ ] `npm test` in `site/` reports a passing `keep-the-lights-on` test file, including contact-window rules and the 20 Wh / 2.4 W constants, and `npm run build` completes.
- [ ] At 360 px and 1280 px, the Earth/orbit stage is visible without scrolling past a level list, reserved height does not jump, and layout shift stays close to 0 (well under 0.1). Game controls are at least 44 px tall.
- [ ] Level 1 can be finished with the beacon on and the radio off. A contact on **One contact** only counts inside the station window. Leaving the radio on through **Long night** drains the pack into safe mode or a loss.
- [ ] Sound starts muted. Toggling Sound produces a short tone after a user gesture. Play with others still asks `/api/games/moq-token` and stays playable on a 503.
- [ ] Before/after screenshots are under `/workspace/cubesat/games-rework/`. `quest --root . check` exits 0, and the pull request was not merged automatically.
