---
title: Make first contact
patch: First contact
order: 1
summary: Ask the practice CubeSat for one sensor reading and write it down with its units.
minutes: 5
skill: Measurement and units
beginner:
  steps:
    - Press **Ask for a reading**. Your request goes up to the satellite, and the answer comes back down. The mission log shows both.
    - Copy the three numbers into your notes with their units. Temperature is in °C, battery in V (volts) and light in lx (lux).
    - Press it two more times. Which number changes the most between readings?
  check: You have three readings, and every number has a unit next to it.
  discuss: A note says "temperature 20" with no unit. Is that warm or freezing? It depends on whether it means °C or °F.
intermediate:
  steps:
    - Press **Get sensor reading**. The log line shows the reply time in milliseconds (ms) and the sample number.
    - Make a table with five columns, sample number, temperature (°C), bus voltage (V), light (lx) and reply time (ms). Fill one row per reading.
    - Take three readings. Note the fastest and slowest reply.
  check: Your table has three rows, every value has a unit, and you have written the fastest and slowest reply time.
  discuss: The practice link adds a random 180 to 440 ms delay on each leg, up and down. On a real 437 MHz CubeSat link, what else could slow a reply down?
professional:
  steps:
    - Send a sensors request. The log shows the command published on the `classroom/commands` broadcast, then the reply group on `classroom/payload`, track `exchange.v1`.
    - Open **Raw telemetry** and record `sequence`, `captured_unix_ms`, `source` and the three values from the JSON.
    - Take three readings. Work out the mean round-trip time (RTT) and the range (slowest minus fastest).
  check: You logged three JSON samples with their sequence numbers, plus a mean RTT and its range in ms.
  discuss: The age of a reading is the receiver clock minus `captured_unix_ms` from the payload clock. The station accepts a capture time up to 2 s ahead of its own clock (`MAX_CLOCK_SKEW` in `src/main.rs`). What has to be true about the two clocks before you trust an age?
---
