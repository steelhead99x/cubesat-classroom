---
title: Make first contact
patch: First contact
order: 1
summary: "Find the temperature, voltage and light in a single reply."
minutes: 5
skill: Measurement and units
beginner:
  steps:
    - "Press **Ask for a reading**."
    - "Find the temperature (°C), voltage (V) and light (lx). Say each number with its unit or write it down."
  check: "Can you point to all three numbers and name their units?"
  discuss: "What does °C tell you that the number alone cannot?"
intermediate:
  steps:
    - "Press **Get sensor reading** three times."
    - "Copy the reply times in ms from the log."
  check: "Circle the fastest reply."
  discuss: "Why might replies take different amounts of time?"
professional:
  steps:
    - "Get three readings. In **Raw telemetry (last reply)**, copy `sequence` and `captured_unix_ms` after each."
    - "Find the mean and range of the reply times."
  check: "Three samples, a mean and a range in ms."
  discuss: "How is the capture time different from the round-trip time?"
---
