# [S] Rework Recovery Clock into a parachute timing game

## Goal

`/games/recovery-clock/` is a game you play in the first ten seconds, not a pair of forms that only work at a real launch. You launch a model rocket, open its chute at the right moment, and land it in the recovery flags before the wind carries it into the trees, the road or the pond. Levels, stars and a score make it worth replaying. The original field round stays as the class view: an observer at a real launch opens a round, the crew predicts the time under the chute, and the observer shares the measured time over MoQ.

## Plan

1. Put the flight model in `site/src/games/recovery-clock/logic.mjs`, with tests in `site/tests/recovery-clock.test.mjs`. Sources (checked 28 Nov 2026):
   - Motors from NAR certification data on thrustcurve.org: B6 (4.3 N·s, 0.9 s, 12.1 N peak, 19 g), C6 (8.8 N·s, 1.9 s, 14.1 N peak, 24 g) and D12 (16.8 N·s, 1.7 s, 29.7 N peak, 44 g). Each thrust curve integrates to its certified impulse.
   - A BT-50 body tube (24.8 mm) and flat chutes with Cd 0.75 at 30, 45 and 60 cm. Descent speed is v = √(2mg ÷ ρCdA), so a 58 g rocket falls at about 4.2, 2.8 and 2.1 m/s under each.
   - A safe landing is at or under 4.6 m/s, about 15 ft/s, a common hobby target. Anything over 6 m/s breaks the rocket.
   - Opening on command copies a Jolly Logic Chute Release. Wind grows with height on a 1/7 power law. Off the rod, the rocket turns into the airflow (weathercocking), and the rod can tilt up to 20° into the wind (the NAR code allows 30°).
2. Five levels: First flight, Breezy field, Small field (a road downwind), Egg lofter (a 120 g payload on a D12) and Gusty day. Each one has a way to lose: no chute, opened too low, too heavy for the chute, trees, road or pond. Stars: land safely for 1, inside the flags for 2, in the centre ring for 3.
3. Use a shared frame in `site/src/games/field-kit.ts` and `field-kit.css` for Balloon Watch and Swarm Count too. It covers:
   - a canvas stage that fills its box and keeps a 16:10 scene;
   - levels, Start, Pause and Start again;
   - help behind ?, a collapsible How to play block;
   - WebAudio muted by default, plus haptics;
   - Play with others over MoQ, using the same `round` and `reading` events as before, plus `score` events for solo results.
4. Give the game its own page, `site/src/pages/games/recovery-clock.astro`. `[field].astro` skips games that have their own page. Keep the token allowlist, the solo fallback, 44 px taps and low layout shift. Do not edit `.github/workflows`. Do not merge or deploy this pull request without Kyle's OK.

### How to check

- [ ] `npm test` in `site/` passes, including `recovery-clock`. `npm run build` and `npm run build:github` complete.
- [ ] At 360 px and 1280 px the stage is on screen at load, you can launch with one press, and layout shift stays well under 0.1. Every game control is at least 44 px.
- [ ] Never opening the chute loses. Opening low on a calm day lands in the flags. Opening a 60 cm chute at 200 m in the breezy level lands in the trees. A 10° rod tilt moves the landing spot upwind.
- [ ] Sound starts muted. Play with others still asks `/api/games/moq-token` for `recovery-clock`. An observer's round and reading reach a second station, and the levels still work on a 503.
- [ ] Before and after screenshots are under `/workspace/cubesat/games-rework/`. `quest --root . check` exits 0.
