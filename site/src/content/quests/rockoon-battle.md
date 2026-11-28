---
title: Rockoon Battle
patch: Wind reader
order: 7
summary: Launch a rocket from a balloon, see how the wind pushes it, and correct your aim on the next shot.
minutes: 15
skill: Prediction and correction
tool:
  name: Rockoon Battle
  href: /games/rockoon-wars/#step-wind
  note: A game for 2 to 4 crews on one screen or online. The wind and the flight are a simulation, not a real rocket.
beginner:
  steps:
    - Press **Play on this computer** and pick 2 crews.
    - Before each launch, look at the wind arrow at the top. Write down which way it points.
    - Launch. Did your rocket land on the side the wind blew toward? Change your aim and launch again.
  check: You wrote down the wind for at least three launches and what you changed each time.
  discuss: A rockoon is a rocket carried up by a balloon. James Van Allen's team launched real ones from ships in the 1950s. How does the wind move your rocket twice, once on the balloon and once in flight?
intermediate:
  steps:
    - Pick one crew and a round with wind. On the first launch, aim straight at the ring. Record the wind, angle, power, rocket and score.
    - Keep the same power and rocket for that crew's other two launches. Change only the angle, a little upwind each time.
    - Before you compare, note whether a hit moved the launch pad or the target.
  check: Your table has three launches by one crew in one round, and one sentence on what happened when you aimed upwind.
  discuss: Real balloon and rocket teams wait for low winds before they launch. Use your table to explain why.
professional:
  steps:
    - Read `balloonPosition`, `releasePoint` and `WIND_ACCEL` in `site/src/games/rockoon-wars/logic.mjs`. For a wind of 10, work out how far sideways the balloon drifts before release, in game pixels.
    - Compare the dashed balloon path with your number. Repeat in a second round with a different wind.
    - Record the simulated air pressure at the pad and at release, from `pressureHpa`. Say how much of the atmosphere's pressure is left at release.
  check: You worked out a 15 px drift for a wind of 10, checked two winds in the game, and recorded both pressures in hPa.
  discuss: The game avoids `Math.pow` and uses a seeded random number generator so every screen in an online room computes the same flight. Why does that matter when one computer replays another crew's moves?
---
