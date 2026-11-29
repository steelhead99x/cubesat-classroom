---
title: Fresh or historical?
patch: Fresh data
order: 4
summary: "Find when the station marks a reading old."
minutes: 5
skill: Data quality
beginner:
  steps:
    - "Press **Ask for a reading**. Watch **Fresh** change to **Historical**."
    - "Ask again, then press **Pause contact**. Watch what happens to the label."
  check: "You saw the label change both ways."
  discuss: "Why label an old reading?"
intermediate:
  steps:
    - "Use **Get sensor reading** and time when **Historical** appears."
    - "Get a second reading and pause contact straight away. Compare the two times."
  check: "Write when each sample stopped counting as fresh."
  discuss: "Would the same time limit suit a sensor that reports once a minute?"
professional:
  steps:
    - "Copy `captured_unix_ms` from **Raw telemetry (last reply)**."
    - "Compare the displayed age at the label change with `MAX_AGE_MS` in the demo."
  check: "Record the threshold in ms."
  discuss: "What if the sender and receiver clocks disagree?"
---
