---
title: Keep the Lights On
patch: Power budget
order: 12
summary: Run a 1U CubeSat through sunlight and eclipse, switch the radio and camera, and keep the battery above the safe-mode floor.
minutes: 15
skill: Power budgets
tool:
  name: Keep the Lights On
  href: /games/keep-the-lights-on/#step-sun
  note: A game. Everything you see is a desk model of a 1U power budget, sped up so one 90-minute orbit plays in 45 seconds.
beginner:
  steps:
    - Open the game and play level 1, **Quiet orbit**. Leave the beacon on and the radio and camera off. Watch the battery in sunlight and in eclipse.
    - Write down the lowest battery percent you reached and how many stars you earned. Earning at least one star opens the next level.
    - Play level 2, **One contact**. Turn the radio on only long enough to complete the contact, then switch it off.
    - Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have a lowest battery percent for Quiet orbit and a score for One contact, and you can say when you switched the radio off.
  discuss: Why does the battery fall in Earth's shadow even if you are not using the radio?
intermediate:
  steps:
    - Levels open in order. Earn at least one star on a level to open the next. The game remembers stars in this browser, so a new browser or a private window starts with only level 1 open.
    - Play **Long night**. Try one run with the radio left on, and one run where you switch it off in eclipse. Record the lowest battery percent each time.
    - Play **Photo pass**. Take both photos in sunlight. Note what happens if you leave the camera on in the dark.
    - Make a table of level, which loads were on in eclipse, lowest battery percent and stars.
  check: Your table has at least three runs, and you can say in one sentence why a long eclipse is harder than a short one.
  discuss: Safe mode switches every load off to protect the battery. What work do you lose when that happens, and when would you choose to enter it on purpose?
professional:
  steps:
    - Read `SOLAR_W`, `BATTERY_WH`, `LOADS` and the energy step in `site/src/games/keep-the-lights-on/logic.mjs`. Time is scaled so one 90-minute orbit plays in 45 seconds.
    - Work out the net watts in sunlight and in eclipse for beacon only, then for beacon plus radio. From the eclipse fraction on **Long night**, estimate how many watt-hours the battery loses in one shadow pass with the radio left on.
    - Play **Long night** and compare the lowest battery percent you see with your estimate. If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have net watts, an eclipse watt-hour estimate, and one observation from the game that agrees or disagrees with them, with working.
  discuss: The game uses a simple on-or-off solar input and a fixed eclipse fraction. Which of your conclusions would change on a real 1U with a changing sun angle, and which would not?
---
