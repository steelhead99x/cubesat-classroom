---
title: Hold the Point
patch: Attitude
order: 14
summary: "Keep a CubeSat pointed during a contact."
minutes: 15
skill: Attitude control
tool:
  name: Hold the Point
  href: /games/hold-the-point/
  note: "Desk simulation of a CubeSat with one reaction wheel."
beginner:
  steps:
    - "Play **Settle**. Tap **Left** or **Right** to move the nose toward the line."
    - "Press **Coast** near the line. Record time within 8°."
  check: "You have a hold time in seconds."
  discuss: "What did the CubeSat do after you pressed Coast?"
intermediate:
  steps:
    - "Play **A nudge** twice. Hold the button in one run and use short pulses in the other."
    - "Compare hold time and watch whether the wheel bar fills."
  check: "Two hold times and a note about the wheel."
  discuss: "What can a full wheel no longer do?"
professional:
  steps:
    - "Find `MOMENTUM_LIMIT` and `WHEEL_TORQUE` in `crates/classroom-games/src/lib.rs`. Divide momentum capacity by torque."
    - "On **Don’t fill the wheel**, watch how long a full command takes to fill the wheel."
  check: "A calculated time and an observation in seconds."
  discuss: "Why might the game time differ if the wheel was already spinning?"
---
