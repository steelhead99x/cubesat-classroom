# [S] Rework Read the Beacon into a timed downlink pass

## Goal

`/games/read-the-beacon/` is a fast arcade decoder, not a lesson page with a hex pad. Frames stream in during a visible satellite pass. The player keeps good frames, drops broken ones, and can lose. Sound is muted by default. The MoQ class room is unchanged.

## Plan

1. Keep the 7-byte frame, CRC-8/SMBUS, `flipBit` and the MoQ class room (`cdn.moq.pro`, `@moq/net`, `POST /api/games/moq-token`, room `hikd/games/read-the-beacon/live`, station and events tracks, solo fallback). Do not change other games or shared lists unless a reference would be wrong.
2. Replace the turn-based accept / nibble-pad loop with a real-time pass in `logic.mjs`: arrival windows, keep / drop / repeat, combo scoring, a way to lose, and five passes that get shorter and hide the CRC hint.
3. Draw the pass on a reserved-size canvas (satellite, dish, bitstream, window timer). Add WebAudio (muted by default, with a toggle) and short haptics. No wall of text before the first pass; the debrief comes after.
4. Use plain, specific copy for ages 13 and up. Note in this quest and on the page that CRC-8/SMBUS is a desk model; AX.25 2.2 §4.4.2 uses a 16-bit FCS, and FUNcube-1 / AO-73 (AMSAT-UK) is a 1200 bit/s BPSK beacon on 145.935 MHz, about 47 ms for 56 bits.
5. Update the student lesson, how-to steps and tests. Run `npm test`, `npm run build` and `npm run build:github` in `site/`. Do not add or modify `.github/workflows`. Do not merge or deploy without an explicit OK.

### Sources

- CRC-8/SMBUS (polynomial 0x07, init 0): RevEng CRC catalogue; used here as a short teaching check.
- AX.25 Link Access Protocol for Amateur Packet Radio, version 2.2, §4.4.2 (Frame Check Sequence, CRC-CCITT / ISO/IEC 3309).
- FUNcube-1 (AO-73) downlink: 145.935 MHz, 1200 bit/s BPSK telemetry (AMSAT-UK FUNcube).

### How to check

- [ ] The first pass starts within a few seconds of Start. Keep and Drop are at least 44px. The stage has a reserved aspect ratio (CLS well under 0.1) at 360px and 1280px, and the playfield is visible without scrolling past a wall of chrome on a 360px-wide screen.
- [ ] A perfect First lock pass wins, and timing out every frame loses. Later passes hide the CRC hint and use shorter windows.
- [ ] Sound is off until the toggle is pressed. Play with others still uses the MoQ token path, and the game stays playable if the relay is offline.
- [ ] `npm test` in `site/` passes, `npm run build` completes, `quest --root . check` exits 0, and the pull request was not merged automatically.
