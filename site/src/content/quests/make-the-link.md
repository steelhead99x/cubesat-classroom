---
title: Make the Link
patch: Link budget
order: 13
summary: "Track a pass and compare radio settings."
minutes: 15
skill: Radio link budgets
tool:
  name: Make the Link
  href: /games/make-the-link/
  note: "Desk simulation. A star unlocks the next level."
beginner:
  steps:
    - "Choose **Overhead pass** and press **Start**."
    - "Drag the antenna aim with the satellite. Read your packet count after the pass."
  check: "Record your packet count."
  discuss: "When was the satellite easiest to follow?"
intermediate:
  steps:
    - "Play **Low pass** twice with the same antenna and bitrate."
    - "Change only transmit power. Compare packets caught."
  check: "Two power settings and two packet counts."
  discuss: "What does higher power cost the battery?"
professional:
  steps:
    - "Find the beam widths in `make-the-link/logic.mjs`."
    - "Run the same pass with **Dipole** and **Dish**. Keep power and bitrate fixed."
  check: "Record both beam widths and both packet counts."
  discuss: "Why might the higher-gain dish catch fewer packets?"
---
