---
title: Pick the Orbit
patch: Pick orbit
order: 16
summary: Place a circular low-Earth orbit on a globe so the ground track hits the mission targets, then launch and see whether the orbit holds.
minutes: 15
skill: Orbit design
tool:
  name: Pick the Orbit
  href: /games/pick-the-orbit/#step-place
  note: A game. Period uses μ = 398600.4418 km³/s² and a mean Earth radius of 6371 km. Eclipse assumes the sun is in the orbit plane (β = 0). ISS and Landsat 8 figures are classroom targets, not a flight design.
beginner:
  steps:
    - "Open the game and press Start on **Over Svalbard**. Tilt the orbit until the ground track crosses Ny-Ålesund (78.9° N), then launch. Write the inclination you used and your score."
    - "Play **Frequent contact**. Lower the altitude until you have at least 15 orbits a day and the classroom station at 45° N is flown over at least twice, then launch."
    - "Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer."
  check: You have the inclination from Over Svalbard and the altitude from Frequent contact written down.
  discuss: Why does a lower orbit give you more passes a day, and why does that also mean a longer share of each orbit is in Earth’s shadow?
intermediate:
  steps:
    - "Missions open in order. Later ones give you a launch window. The game remembers stars in this browser."
    - "Play **Meet the station**. Match an ISS-like orbit: period within 2 minutes of 92.6 minutes and inclination within 2° of 51.64°. Write the altitude and inclination you launched."
    - "Play **Power and coverage**. Stay at or above 400 km, keep eclipse at or under 36%, and cover the 45° N station twice a day. Try one altitude that is too low and one that works."
    - "Make a table of mission, altitude, inclination, period, orbits per day and eclipse fraction."
  check: Your table has at least three runs, and you can say in one sentence how raising altitude trades passes for a shorter eclipse.
  discuss: A polar orbit covers the poles, but a mid-latitude classroom station still needs enough passes. What do you give up if you only raise inclination, and what do you give up if you only raise altitude?
professional:
  steps:
    - "Read `periodS`, `eclipseFraction` and `evaluate` in `site/src/games/pick-the-orbit/logic.mjs`. Period is 2π times the square root of a cubed over μ, with a equal to Earth’s radius plus altitude."
    - "Pick 410 km and 705 km. Work out the period, eclipse fraction and orbits per day by hand or with a short programme. Compare those figures with the game readout, and with the published ISS (~92.6 min) and Landsat 8 (705 km, 98.2°) figures."
    - "If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself."
  check: You have period, eclipse and orbits-per-day values for two altitudes, with working, and one observation from the game that agrees or disagrees with them.
  discuss: The game holds the sun in the orbit plane and keeps the orbit circular. Which of your conclusions would change with a real beta angle or a slightly eccentric orbit, and which would not?
---
