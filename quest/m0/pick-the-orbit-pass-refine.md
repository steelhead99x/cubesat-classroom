# [S] Count every Pick the Orbit pass, even short ones

## Goal

Pick the Orbit counts a pass over a target whenever the ground track enters the target's circle, even when the pass is shorter than the gap between track samples. A plan that really flies the station twice a day wins.

## Plan

1. Review finding M4 (main at `470e02e`): `evaluate()` sampled one sidereal day at 480 points, 180 s apart, about 11° of ground track. A 7° circle can sit between two samples. At 400 km, 57° and RAAN 170°, Frequent contact found 0 passes over the 45° N station, while 10x resolution finds 4 (2 needed).
2. In `site/src/games/pick-the-orbit/logic.mjs`, add `passWindows()`. It refines every coarse local minimum of the distance with a golden-section search, then finds each pass edge with bisection on the station-radius crossing. `evaluate()` uses it for pass counts and closest approach. The drawn track and the rest of the rules stay the same.
3. Add regression tests in `site/tests/pick-the-orbit.test.mjs`: the exact review case, and a sweep that checks the refined count against 100x sampling.
4. Keep the MoQ class room and solo fallback. Do not edit `.github/workflows`.

### How to check

- [ ] `node --test tests/pick-the-orbit.test.mjs` passes, including `a pass that slips between coarse samples still counts (400 km, 57°, RAAN 170°)` and `refined pass counts match a 100x sampling across many orbits`.
- [ ] `npm test`, `npm run build` and `npm run build:github` pass in `site/`. `quest --root . check` exits 0.
- [ ] Live at 360 px and 1280 px, Frequent contact at 400 km, 57° and RAAN 170° shows 4 passes and can launch to a win. Play with others still connects over MoQ.
