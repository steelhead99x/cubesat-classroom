---
title: Read the Beacon
patch: Telemetry
order: 15
summary: "Check incoming frames before keeping them."
minutes: 15
skill: Telemetry decoding
tool:
  name: Read the Beacon
  href: /games/read-the-beacon/#step-keep
  note: "Desk simulation with a CRC error check."
beginner:
  steps:
    - "Play **First lock**. Press **Keep** when the CRC passes and **Drop** when it fails."
    - "At the end, record how many good frames you kept."
  check: "You have one good-frame count."
  discuss: "Why drop a frame with a failed CRC?"
intermediate:
  steps:
    - "Play **Flipped bits**. Use **Repeat** on one failed frame."
    - "Check the new copy before pressing **Keep**. Record your repeats left."
  check: "You have a note on what happened to the replacement frame."
  discuss: "When would you save a repeat for later?"
professional:
  steps:
    - "Use `encodeFrame` and `decodeFrame` in `read-the-beacon/logic.mjs` to test a clean frame."
    - "Use `flipBit` on a data byte and test it again."
  check: "Record the CRC result before and after the flip."
  discuss: "Does a failed CRC tell you which bit changed?"
---
