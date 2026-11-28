# [S] Rework Make the Link into a pass-tracking game

## Goal

`/games/make-the-link/` is a timing and aiming game through a UHF pass, not a lesson page of power/rate buttons. The player feels the tradeoff in the first ten seconds: a wide, weak dipole versus a 12° dish that drops the link if you miss. Sound is muted by default. The MoQ class room and solo fallback stay.

## Plan

1. Keep the link budget in `site/src/games/make-the-link/logic.mjs` honest, with tests in `site/tests/make-the-link.test.mjs`. Sources (checked 28 Nov 2026):
   - Frequency: 437 MHz, a common IARU-coordinated amateur CubeSat downlink band (435–438 MHz).
   - Bitrate: 9600 bit/s GMSK/AX.25 is a standard amateur CubeSat downlink; 1200 bit/s is the slower fallback.
   - Path loss: ITU-R P.525 free-space formula, `20 log10(d_km) + 20 log10(f_MHz) + 32.45`.
   - Antenna: a half-wave dipole is 2.15 dBi. A small classroom Yagi is modeled at 10 dBi with a 28° half-power beam. A compact dish/helix is modeled at 16 dBi with a 12° beam. Pointing loss is 3 dB at the beam edge (the half-power definition).
   - Transmitter: 10 mW, 100 mW and 1 W (10 / 20 / 30 dBm), typical CubeSat beacon-to-1 W-class settings.
   - Range: an ISS-class orbit around 400 km at 51.6° inclination; overhead range is a few hundred kilometres, horizon range a couple of thousand.
2. The player aims along the pass (drag the sky or arrow keys). A dish left on the rise horizon misses the goal; tracking with a sensible power and rate can win.
3. The stage comes first (16:10, min-height 16 rem) with a ground station in the foreground, a beam cone, and the CubeSat on the pass. HUD sits on the canvas. Level chips stay hidden until Levels is pressed. First visit shows a short start card.
4. WebAudio (`feel.ts`) is muted by default, with a Muted/Sound toggle and the M key. Short `navigator.vibrate` pulses on packets, lock and miss.
5. Keep `net.ts`, the token allowlist, 44 px taps, low CLS, and the solo fallback. Do not edit `.github/workflows`. Do not merge or deploy this pull request automatically.

### How to check

- [ ] `npm test` in `site/` reports a passing `make-the-link` test file, including pointing-loss and “dish left at the horizon misses” cases, and `npm run build` completes.
- [ ] At 360 px and 1280 px the pass stage is visible without a level-list wall, reserved height does not jump, and layout shift stays close to 0 (well under 0.1). Game controls are at least 44 px tall.
- [ ] Level 1 can be finished by tracking with 100 mW and 1200 bit/s on a dipole. A dish that is not tracked misses a distant pass.
- [ ] Sound starts muted. Play with others still asks `/api/games/moq-token` and stays playable on a 503.
- [ ] Before/after screenshots are under `/workspace/cubesat/games-rework/`. `quest --root . check` exits 0, and the pull request was not merged automatically.
