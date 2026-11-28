---
title: Make the Link
patch: Link budget
order: 13
summary: Track a 437 MHz CubeSat through a pass. Aim the ground antenna, pick power and bitrate, and catch enough packets before the satellite sets.
minutes: 15
skill: Radio link budgets
tool:
  name: Make the Link
  href: /games/make-the-link/
  note: A game. Everything you see is a desk model of a 437 MHz pass. Free-space path loss uses the ITU classroom formula, sped up so one pass fits in about a minute.
beginner:
  steps:
    - Open the game and play level 1, **Overhead pass**. Start on **Slow** and **100 mW**. Watch the range and the SNR numbers as the CubeSat rises and sets.
    - Write down how many packets you caught and the lowest SNR you saw. Earning at least one star opens the next level.
    - Play level 2, **Low pass**. If the link opens when the CubeSat is low, try 1 W or stay on Slow. Which change helped more?
    - Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have a packet count for Overhead pass and a note on which change helped on Low pass.
  discuss: Why is the signal weaker when the CubeSat is low on the horizon, even if the transmitter has not changed?
intermediate:
  steps:
    - Levels open in order. Earn at least one star on a level to open the next. The game remembers stars in this browser.
    - Play **Low pass** twice. Use 1 W and Slow the first time, then 100 mW and Slow the second. Record packets caught.
    - Play **Pick an antenna**. Try the dipole, then the Yagi, with the same power and rate. How many extra packets did the Yagi bring?
    - Play **Power care**. Catch the packets without leaving 1 W on for the whole pass. Make a table of level, power, rate, antenna and packets.
  check: Your table has at least three runs, and you can say in one sentence when a slower rate beats more power.
  discuss: A slower rate reaches farther, but each packet takes longer. What does that cost on a short pass?
professional:
  steps:
    - Read `fsplDb`, `receivedDbm` and `noiseFloorDbm` in `site/src/games/make-the-link/logic.mjs`. Path loss is `20 log10(range km) + 20 log10(freq MHz) + 32.45`.
    - For **Low pass**, compute path loss, received power and SNR at closest and farthest range for 100 mW, a dipole and Slow. Compare your two SNR values with the readout in the game.
    - If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have path loss, received power and SNR at both ends of the pass, with working, and one observation from the game that agrees or disagrees with them.
  discuss: The game uses a fixed extra loss and a simple noise floor. Which of your conclusions would change with rain fade, pointing loss or a noisier site, and which would not?
---
