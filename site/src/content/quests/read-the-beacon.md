---
title: Read the Beacon
patch: Telemetry
order: 12
summary: Decode a short CubeSat beacon, trust a frame only when its CRC passes, and repair a flipped nibble when you cannot ask again.
minutes: 15
skill: Telemetry decoding
tool:
  name: Read the Beacon
  href: /games/read-the-beacon/#step-crc
  note: A game. Everything you see is a desk model of a 7-byte beacon. The CRC-8 check uses the SMBUS polynomial. The fields are a classroom scale, not a flight design.
beginner:
  steps:
    - Open the game and play level 1, **Clean copy**. Read the temperature and voltage on each frame. Press Accept only when the CRC says Pass.
    - Write down the sequence numbers and voltages you accepted, and how many stars you earned. A star opens the next level.
    - Play level 2, **A flipped bit**. When the CRC fails, press Retransmit, then Accept the clean copy.
    - Press **Play with others** to join the class room over MoQ. If the relay is offline, you can still play on this computer.
  check: You have a list of accepted voltages from Clean copy, and you know what you pressed when a CRC failed on A flipped bit.
  discuss: Why is it safer to throw away a frame with a bad CRC than to write its temperature in your log?
intermediate:
  steps:
    - Levels open in order. The game remembers stars in this browser.
    - Play **A flipped bit** and count how many retransmits you used. Then play **Repair a nibble**. You only get one retransmit, so fix at least one frame with the hex pad.
    - On a repaired frame, write the byte you changed and whether the CRC passed afterwards.
    - Play **A noisy pass**. Make a table of level, frames accepted, retransmits used, and frames you repaired or skipped.
  check: Your table has at least three runs, and you can say in one sentence when you would rather retransmit than repair.
  discuss: A retransmit costs time and power on the CubeSat. What do you give up by repairing on the ground instead, and what do you keep?
professional:
  steps:
    - Read `crc8`, `encodeFrame` and `decodeFrame` in `site/src/games/read-the-beacon/logic.mjs`. The check is CRC-8/SMBUS over the first six bytes.
    - Take one failed frame from **Repair a nibble**. Work out the CRC of the six data bytes by hand or with a short programme, then find the nibble that makes the CRC match. Compare that with what the game accepts.
    - If you use an SI (Super Intelligence) assistant to check the arithmetic, you still write the working yourself.
  check: You have a CRC value and a repaired nibble, with working, and one observation from the game that agrees or disagrees with them.
  discuss: A CRC detects many flipped bits, but not all patterns, and it does not tell you which bit failed. Which of your conclusions would change with a stronger code, and which would not?
---
