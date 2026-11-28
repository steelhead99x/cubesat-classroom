---
title: Hold the Point
patch: Attitude
order: 14
summary: Keep a CubeSat pointed with a reaction wheel, stay inside the error limit during a contact, and do not let the wheel fill up.
minutes: 15
skill: Attitude control
tool:
  name: Hold the Point
  href: /games/hold-the-point/#step-nudge
  note: A game. Everything you see is a desk model of a 1U with one reaction wheel. Time, inertia and wheel limits are a classroom scale, not a flight design.
beginner:
  steps:
    - Open the game and play level 1, **Settle**. If the nose is to the right of the line, press **Left**. When the error is near zero, press **Coast**.
    - Write down how many seconds you held inside 8° and how many stars you earned. A star opens the next level.
    - Play level 2, **A nudge**. Use short pulses instead of holding the button down. What happens to the wheel bar if you hold it?
    - Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have a hold time for Settle and a note about what happens if you hold the torque on during A nudge.
  discuss: Why does the CubeSat keep turning for a moment after you press Coast?
intermediate:
  steps:
    - Levels open in order. The game remembers stars in this browser.
    - Play **A nudge** twice. Once hold Left or Right for long stretches, and once use short pulses. Record hold time and whether the wheel filled up.
    - Play **Hold the pass**. Get the error small before the contact window opens, then pulse only as needed.
    - Play **Don’t fill the wheel**. Make a table of level, pulse style, hold time, and whether the wheel saturated.
  check: Your table has at least three runs, and you can say in one sentence why a full wheel is a problem during a contact.
  discuss: Operators often leave the wheel away from its limits on purpose. What do they give up by doing that, and what do they keep?
professional:
  steps:
    - Read `I_BODY`, `H_MAX`, `T_WHEEL` and the body step in `site/src/games/hold-the-point/logic.mjs`. The body equation is `I · alpha = −wheel torque + disturbance`.
    - Work out how many seconds of full torque it takes to fill the wheel from empty (`H_MAX / T_WHEEL`). Compare that with how you played **Don’t fill the wheel**.
    - If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have the fill time in seconds, with working, and one observation from the game that agrees or disagrees with it.
  discuss: A real 1U often has three wheels and a way to unload momentum with magnetorquers. Which of your conclusions still hold with those extras, and which would change?
---
