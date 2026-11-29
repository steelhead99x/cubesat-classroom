---
title: Pick the Orbit
patch: Pick orbit
order: 16
summary: "Place a simulated orbit over a mission target."
minutes: 15
skill: Orbit design
tool:
  name: Pick the Orbit
  href: /games/pick-the-orbit/#step-place
  note: "Desk simulation. A star unlocks the next mission."
beginner:
  steps:
    - "Open **Over Svalbard**. The mission starts right away."
    - "Tilt the orbit until the ground track crosses the target. Press **Launch**."
  check: "Record the inclination and whether the target was reached."
  discuss: "Why does a flatter orbit miss a far-north target?"
intermediate:
  steps:
    - "Open **Frequent contact**. Record the target’s pass count at two altitudes."
    - "Keep inclination and ground-track rotation fixed. Compare period and eclipse time."
  check: "Two altitudes with period, eclipse time and target passes."
  discuss: "Which altitude best fits this mission?"
professional:
  steps:
    - "Use `periodS` in `pick-the-orbit/logic.mjs` to calculate the period at one altitude."
    - "Compare with the readout. Then change inclination only and compare the target coverage."
  check: "Two period values in the same units and a note on coverage."
  discuss: "Why does tilt change coverage without changing period?"
---
