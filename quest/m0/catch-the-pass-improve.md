# [S] Catch the Pass: sky first, teach in the pass, clearer juice

## Goal

`/games/catch-the-pass/` starts on the sky. The 7-step rail and the pre-start overlay are gone. The first pass teaches by playing, with a short line of coaching and a debrief after. A caught packet and a missed packet look and feel different. Sound stays muted by default. The MoQ live sky is unchanged.

## Plan

1. Auto-start the first pass so the satellite is rising within the first seconds. Keep How to play behind the ? button.
2. On small screens, put the canvas above the chrome (levels, antenna, receiver, long heading).
3. On a catch, show a green pop, a flash ring, and a short haptic. On a miss, show a red LOST pop, a red flash, a shake, and a longer haptic.
4. Drop the GameSteps card grid from the page. Keep a short debrief after the pass.
5. Add or update tests, rebuild `docs/` for this game, and keep 44px taps and a reserved 16/10 stage.

### How to check

- [ ] At 360px the sky is in the first viewport, with Keep/aim controls reachable without a tutorial wall.
- [ ] A first visit does not open “How to play” or a Start card over the sky.
- [ ] Catch and miss feedback are visually distinct.
- [ ] `npm test` and `npm run build:github` succeed. `quest --root . check` is clean.
