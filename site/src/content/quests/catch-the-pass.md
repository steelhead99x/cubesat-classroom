---
title: Catch the Pass
patch: Packet catcher
order: 6
summary: "Track a CubeSat and compare two radio settings."
minutes: 15
skill: Tracking and radio links
tool:
  name: Catch the Pass
  href: /games/catch-the-pass/
  note: "Desk simulation. Press Got it! if Help opens. A star unlocks the next level."
beginner:
  steps:
    - "Choose **First light** and press **Start**."
    - "Drag the aiming circle onto the satellite. Keep it there while the signal bar is green."
  check: "Record packets caught and stars."
  discuss: "What happens when you aim away?"
intermediate:
  steps:
    - "Play **Low pass** with **Fast**, then replay it with **Far**."
    - "Keep the same antenna. Compare the packet counts."
  check: "Two packet counts from the same level."
  discuss: "When was Far easiest to use?"
professional:
  steps:
    - "In `catch-the-pass/logic.mjs`, compare `minSnr` and `airtime` for SF7 and SF12."
    - "Calculate the threshold difference in dB and the airtime ratio. Compare with **Low pass**."
  check: "Two calculations and one game observation."
  discuss: "What does longer airtime cost during eclipse?"
---
