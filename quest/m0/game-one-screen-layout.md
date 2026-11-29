# [S] Put every game on one screen under the header

## Goal

On a game page, the stage and the main controls fit in the first screen: `100dvh` minus the site header, centered, with no scroll required to start play. The stage scales and keeps its aspect ratio (16:10, or the Rockoon hillside). Controls sit beside the stage from 900px up, and under it on a phone. How to play stays behind a `?` button. Layout shift stays under 0.05. Tap targets stay at 44px. This is the shared layout for every game, including the field games.

## Plan

1. Add a `.play-shell` in `site/src/games/game-layout.css` that fills `calc(100dvh - var(--site-header-h))`, with a `.play-layout` that caps the stage and controls to the leftover first-screen height.
2. Wrap crumbs, the heading and the play section on every game page. Catch the Pass and Rockoon Battle get an explicit stage + `.play-controls` split; Read the Beacon and Pick the Orbit reuse `.play` / `.side`.
3. Shrink `GameHeading` inside the play shell, especially on short and landscape phones (360×640, 390×844, 640×360, 844×390, 768×1024, 1280×800, 1920×1080).
4. Give field games (`balloon-watch`, `recovery-clock`, `swarm-count`) the same shell, a `?` how-to, and a two-column role layout on a wide screen.
5. Add `site/tests/game-one-screen-layout.test.mjs`. Check CLS under 0.05 and 44px taps in the layout preview.

### How to check

- [ ] At 360×640, 390×844, 768×1024, 1280×800 and 1920×1080, and on a phone in landscape (640×360, 844×390), the stage and the main controls are on the first screen.
- [ ] The stage keeps its aspect ratio as the window changes; it does not stretch or crop the playfield.
- [ ] Desktop places controls beside the stage; a portrait phone stacks them under the stage.
- [ ] How to play is behind a `?` (existing `data-help`, or the field-game details control).
- [ ] Layout shift on load is below 0.05. Buttons in the play chrome are at least 44×44px.
- [ ] `node --test site/tests/game-one-screen-layout.test.mjs` and `npm test` in `site/` pass.
- [ ] `npm run build:github` in `site/` succeeds with `docs/` up to date.
