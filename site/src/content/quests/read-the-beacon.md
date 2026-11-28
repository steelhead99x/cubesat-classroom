---
title: Read the Beacon
patch: Telemetry
order: 15
summary: Catch a CubeSat beacon during a short pass. Keep a frame only when you trust its CRC, and drop it when a bit has flipped.
minutes: 15
skill: Telemetry decoding
tool:
  name: Read the Beacon
  href: /games/read-the-beacon/#step-keep
  note: A game. The 7-byte frame and CRC-8/SMBUS check are a classroom model. Real amateur AX.25 beacons use a 16-bit FCS, and a 1200 bit/s beacon would send these 56 bits in about 47 ms; the game slows that so you can judge each frame.
beginner:
  steps:
    - "Open the game and press Start on **First lock**. Keep each frame whose CRC passes. Drop the ones that fail. Write the number of good frames you logged and your score."
    - "Play **Flipped bits**. When a frame fails the CRC, try a Repeat once, then Keep the clean copy. Count how many repeats you had left."
    - "Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer."
  check: You have a score from First lock, and you know what you pressed when a CRC failed on Flipped bits.
  discuss: Why is it safer to drop a frame with a bad CRC than to write its temperature in your log?
intermediate:
  steps:
    - "Passes open in order. The game remembers stars in this browser."
    - "Play **Weak signal**. There is no CRC hint. Make a table of kept, dropped, missed and repeats used."
    - "Play **Short pass**. The windows are tighter and you have one repeat. Compare your score with Weak signal."
  check: Your table has at least two later passes, and you can say in one sentence when you would rather spend a repeat than drop the frame.
  discuss: A retransmit costs time and power on the CubeSat, and the pass will not wait. What do you give up by asking for a repeat, and what do you keep?
professional:
  steps:
    - "Read `crc8`, `encodeFrame` and `decodeFrame` in `site/src/games/read-the-beacon/logic.mjs`. The check is CRC-8/SMBUS over the first six bytes."
    - "Work out the CRC of a six-byte body by hand or with a short programme, then flip one data bit and show that the check fails. Compare that with a failed frame in **Last downlink**."
    - "If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself."
  check: You have a CRC value and a flipped-bit counter-example, with working, and one observation from the game that agrees or disagrees with them.
  discuss: A CRC detects many flipped bits, but not all patterns, and it does not tell you which bit failed. Which of your conclusions would change with a 16-bit AX.25 FCS, and which would not?
---
