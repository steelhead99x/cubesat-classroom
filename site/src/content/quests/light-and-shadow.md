---
title: Light and shadow
patch: Eclipse
order: 5
summary: "Chart the practice CubeSat’s light readings."
minutes: 10
skill: Patterns in data
beginner:
  steps:
    - "Press **Ask for a reading** every five seconds for 30 seconds."
    - "Write down time and light in lx. Circle readings of 0 lx."
  check: "Your notes include a bright reading and a dark one."
  discuss: "What could make the light drop to zero?"
intermediate:
  steps:
    - "Record time and light every five seconds for a minute."
    - "Plot the readings. Estimate how long light stays on and off."
  check: "Your graph shows a repeating pattern."
  discuss: "What would change if you took readings less often?"
professional:
  steps:
    - "Use **Raw telemetry (last reply)** to log `sequence` and light around a change."
    - "Compare your samples with the light rule in `StationDemo.astro`."
  check: "Your notes include a sequence number on each side of a change."
  discuss: "What would an orbit model need to predict an eclipse?"
---
