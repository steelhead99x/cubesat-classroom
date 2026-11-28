---
title: Pick the Orbit
patch: Pick orbit
order: 12
summary: Choose a circular low-Earth altitude and inclination so the period, eclipse and ground coverage fit the mission.
minutes: 15
skill: Orbit design
tool:
  name: Pick the Orbit
  href: /games/pick-the-orbit/#step-altitude
  note: A game. Everything you see is a desk model of a circular low-Earth orbit. The period uses the standard Earth gravitational parameter. The eclipse fraction is for the sun in the orbit plane. These are classroom figures, not a flight design.
beginner:
  steps:
    - Open the game and play level 1, **Frequent contact**. Move the altitude slider and watch passes per day. Press Confirm when you have at least 15 passes a day.
    - Write down the altitude, period and passes per day you locked in, and how many stars you earned. A star opens the next mission.
    - Play level 2, **See the poles**. Raise the inclination to at least 80°, then raise the altitude until the eclipse fraction is under 37%.
    - Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have numbers from Frequent contact written down, and you know which sliders you moved on See the poles.
  discuss: Why does a lower orbit give you more passes a day, and why does that also mean a longer share of each orbit is in Earth’s shadow?
intermediate:
  steps:
    - Missions open in order. The game remembers stars in this browser.
    - Play **Meet the station**. Aim for a period within 2 minutes of 93 minutes and an inclination within 3° of 51.6°. Write the altitude and inclination you locked in.
    - Play **Power and coverage**. You need inclination of at least 45°, at least 14 passes a day, and an eclipse no longer than 36% of the orbit. Try one altitude that is too low and one that works.
    - Make a table of mission, altitude, inclination, period, passes per day and eclipse fraction.
  check: Your table has at least three runs, and you can say in one sentence how raising altitude trades passes for a shorter eclipse.
  discuss: A polar orbit covers the poles, but a mid-latitude club station still needs enough passes. What do you give up if you only raise inclination, and what do you give up if you only raise altitude?
professional:
  steps:
    - Read `periodS`, `eclipseFraction` and `fits` in `site/src/games/pick-the-orbit/logic.mjs`. Period is 2π times the square root of a cubed over μ, with a equal to Earth’s radius plus altitude.
    - Pick 400 km and 800 km. Work out the period, eclipse fraction and passes per day by hand or with a short programme. Compare those figures with the game readout.
    - If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have period, eclipse and passes-per-day values for two altitudes, with working, and one observation from the game that agrees or disagrees with them.
  discuss: The game holds the sun in the orbit plane and keeps the orbit circular. Which of your conclusions would change with a real beta angle or a slightly eccentric orbit, and which would not?
---
