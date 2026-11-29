# [S] Keep the Lights On credits the crew relay only during contact

## Goal

In the Keep the Lights On class room, the Survey relay team goal counts a radio station only while it is over a ground station. A radio left on outside a contact window relays nothing, so it gets no credit.

## Plan

1. Review finding L1 (main at `470e02e`): the crew check counted any station with the radio on and out of safe mode, whether or not it was in contact.
2. Publish the live contact-window state as `contact` in the MoQ station state (`game.ts` snapshot, `net.ts` `cleanStation`). Move the team check to `crewGoal()` in `site/src/games/keep-the-lights-on/logic.mjs`, which requires `radio && contact && !safe`. An older peer without the field is not credited.
3. Update the class-board copy to say the radio must be on over a ground station.
4. Keep the MoQ class room and solo fallback. Do not edit `.github/workflows`.

### How to check

- [ ] `node --test tests/keep-the-lights-on.test.mjs` passes, including `crew relay: radio on outside a contact window gets no credit`.
- [ ] Live with two stations in the class room at 360 px and 1280 px: radio on outside contact shows `Radio on in a contact window: 0`.
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`. `quest --root . check` exits 0.
