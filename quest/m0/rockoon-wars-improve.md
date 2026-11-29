# [S] Rockoon Battle: start on the hillside, how-to behind ?

## Goal

`/games/rockoon-wars/` starts on the hillside with a live gold ring in the first second. The 6-step card grid and the first-visit how-to wall are gone. How to play stays behind the ? button. Copy is short and specific. The MoQ room and solo fallback are unchanged.

## Plan

1. On a first visit with no room code, start a two-player hot-seat match and skip the opening shop so the field is visible immediately. Online play and a new local match remain available from the back-to-start menu.
2. Do not open How to play automatically. The ? button still opens a short overlay.
3. Drop the GameSteps card grid. Tighten the heading and coaching line.
4. On small screens, put the hillside first, above the long heading.
5. Keep 44px taps and a reserved stage; update tests, the lesson link, and the GitHub Pages copy for this game.

### How to check

- [ ] At 360px and 1280px the hillside and gold ring are visible in the first second, with no 6-step card wall.
- [ ] A first visit does not show “How to play” or “Play on this computer” over the field.
- [ ] `npm test` and `npm run build:github` succeed. `quest --root . check` is clean.
