---
title: Keep the Lights On
patch: Power budget
order: 12
summary: "Keep the simulated battery charged through eclipse."
minutes: 15
skill: Power budgets
tool:
  name: Keep the Lights On
  href: /games/keep-the-lights-on/
  note: "Desk simulation. A star unlocks the next level."
beginner:
  steps:
    - "Play **Quiet orbit**. Leave only **Beacon** on."
    - "Watch the battery in sunlight and shadow. Write down its lowest percentage."
  check: "Record the lowest charge."
  discuss: "Why did the charge fall in shadow?"
intermediate:
  steps:
    - "Play **One contact**. Turn **Radio** on when the station is in view and off when it sets."
    - "Replay with Radio left on. Compare the lowest battery charge."
  check: "Two battery readings from the same level."
  discuss: "When did the radio draw power without sending useful data?"
professional:
  steps:
    - "In `crates/classroom-games/src/power.rs`, find `SOLAR_WATTS` and `LOAD_WATTS`."
    - "Calculate net watts with just the beacon, then with the beacon and radio. Do both for sunlight and eclipse."
  check: "Four values in watts."
  discuss: "Which case drains the pack fastest?"
---
