---
title: Recovery Clock
patch: Soft landing
order: 17
summary: "Time a simulated parachute opening and read the landing result."
minutes: 8
skill: Timing and descent
tool:
  name: Recovery Clock
  href: /games/recovery-clock/
  note: "Desk simulation. Use Levels. Earn a star on First flight to open Breezy field."
beginner:
  steps:
    - "Open **First flight** and press **Launch**."
    - "When you see **Chute out**, press **Open chute!**."
  check: "Record landing speed and distance from the flags."
  discuss: "What happened to the fall speed when the chute opened?"
intermediate:
  steps:
    - "Run **Breezy field** twice with the same settings."
    - "Open the chute at different heights. Compare the two landing results."
  check: "Two opening heights and two distances from the flags."
  discuss: "Why might earlier opening increase drift?"
professional:
  steps:
    - "Find `chuteCdA` and `terminal` in `recovery-clock/logic.mjs`."
    - "Compare two chute sizes in **Breezy field**. Use the code to explain the speed difference."
  check: "Record the two sizes and landing speeds."
  discuss: "Why can landing speed differ from terminal speed?"
---
