---
title: Keep the Lights On
patch: Power budget
order: 12
summary: Juggle a 1U, 20 Wh pack through sunlight and eclipse. Flip the 3 W radio only when a ground station is in view, and stay above the 20% floor.
minutes: 15
skill: Power budgets
tool:
  name: Keep the Lights On
  href: /games/keep-the-lights-on/
  note: A game. This is a desk model of a 1U power budget. One 90-minute orbit plays in 45 seconds. The 2.4 W solar input and 20 Wh pack are taken from flown EnduroSat and Clyde Space hardware.
beginner:
  steps:
    - Open the game and play level 1, Quiet orbit. Leave the beacon on and the radio and camera off. Watch the pack in sunlight and in eclipse.
    - Write down the lowest battery percent you reached and how many stars you earned. Earning at least one star opens the next level.
    - Play level 2, One contact. Turn the 3 W radio on only while the gold arc says a station is in view, then switch it off.
    - Press Play with others to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have a lowest battery percent for Quiet orbit and a score for One contact, and you can say when you switched the radio off.
  discuss: Why does the pack fall in Earth’s shadow even if the radio is off?
intermediate:
  steps:
    - Levels open in order. Earn at least one star on a level to open the next. The game remembers stars in this browser.
    - Play Long night. Try one run with the radio left on, and one run where you switch it off in eclipse. Record the lowest percent each time.
    - Play Photo pass. Take both photos in sunlight. Note what happens if you leave the camera on in the dark.
    - Make a table of level, whether the radio was on in eclipse, lowest percent and stars.
  check: Your table has at least three runs, and you can say in one sentence why a long eclipse is harder than a short one.
  discuss: Safe mode switches every load off to protect the pack. What work do you lose when that happens, and when would you choose to enter it on purpose?
professional:
  steps:
    - Read `SOLAR_W`, `BATTERY_WH`, `START_FRACTION` and the energy step in `site/src/games/keep-the-lights-on/logic.mjs`. Time is scaled so one 90-minute orbit plays in 45 seconds.
    - Work out the net watts in sunlight and in eclipse for beacon only, then for beacon plus the 3 W radio. From the eclipse fraction on Long night, estimate how many watt-hours the pack loses in one shadow pass with the radio left on.
    - Play Long night and compare the lowest percent you see with your estimate. If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have net watts, an eclipse watt-hour estimate, and one observation from the game that agrees or disagrees with them, with working.
  discuss: The game uses a simple on-or-off 2.4 W face and a fixed eclipse fraction. Which of your conclusions would change on a real 1U with a changing sun angle, and which would not?
---
