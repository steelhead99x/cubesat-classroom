# [S] Rework Pick the Orbit into a launch-planning game

## Goal

`/games/pick-the-orbit/` is a planning game on a globe, not a page of sliders. The player places a circular orbit so the ground track hits mission targets, then launches. A bad plan loses. Sound is muted by default. The MoQ class room is unchanged.

## Plan

1. Keep the vis-viva period, beta-zero eclipse model, and the MoQ class room (`cdn.moq.pro`, `@moq/net`, `POST /api/games/moq-token`, room `hikd/games/pick-the-orbit/live`, station and events tracks, solo fallback). Do not change other games or shared lists unless a reference would be wrong.
2. Add ground-track evaluation against named targets, a launch that freezes the orbit, a way to lose, optional launch windows, and five missions that ramp from “fly Svalbard” to an ISS match and a Landsat-class sun-sync survey.
3. Draw Earth, the orbit, the ground track and the targets on a reserved-size canvas. Dragging the orbit changes inclination and altitude; dragging the Earth slides the track. Add WebAudio (muted by default, with a toggle) and short haptics. No wall of text before the first mission; the debrief comes after launch.
4. Use plain, specific copy for ages 13 and up, with verified figures noted below.
5. Update the student lesson, how-to steps and tests. Run `npm test`, `npm run build` and `npm run build:github` in `site/`. Do not add or modify `.github/workflows`. Do not merge or deploy without an explicit OK.

### Sources

- Earth GM μ = 398600.4418 km³/s² (IERS / NASA) and mean radius 6371 km (IUGG).
- ISS: inclination 51.64°, typical altitude about 400–420 km, period about 92.6 minutes (NASA ISS facts).
- Landsat 8: 705 km, 98.2° sun-synchronous orbit (NASA Landsat). Period at that altitude is about 98.8 minutes from the vis-viva model used in the game.
- Eclipse fraction is the β = 0 (sun in the orbit plane) geometric case, the longest shadow a circular orbit sees; not a full beta-angle model.

### How to check

- [ ] After Start, the globe is the main control. Launch and the altitude / inclination steppers are at least 44px. The stage has a reserved aspect ratio (CLS well under 0.1) at 360px and 1280px, and the playfield is visible without scrolling past a wall of chrome on a 360px-wide screen.
- [ ] A 50° orbit fails Over Svalbard; a 90° orbit can succeed. An ISS-like 410 km / 51.64° orbit fits Meet the station. A 705 km / 98.2° orbit fits the sun-sync survey. Launching a bad plan loses. After launch, altitude and inclination are frozen.
- [ ] Sound is off until the toggle is pressed. Play with others still uses the MoQ token path, and the game stays playable if the relay is offline.
- [ ] `npm test` in `site/` passes, `npm run build` completes, `quest --root . check` exits 0, and the pull request was not merged automatically.
