---
title: Fresh or historical?
patch: Fresh data
order: 4
summary: Find out when a reading stops counting as current, and why the station marks it.
minutes: 5
skill: Data quality
beginner:
  steps:
    - Press **Ask for a reading** and look at the line under the numbers. It starts with **Fresh**.
    - Wait and watch the seconds count up. Write down the second when **Fresh** turns into **Historical**.
    - Press **Pause contact**. What does the line say now?
  check: You found how many seconds a reading stays fresh, and what the line says while contact is paused.
  discuss: A weather report from yesterday says it is sunny. Why can old information be worse than no information?
intermediate:
  steps:
    - Get a reading. Record the age, in seconds, when the label changes to **Historical**.
    - Get a new reading, then pause contact straight away. Record what the label says.
    - Write one rule the next crew can use to decide whether a reading is current.
  check: Your rule names the 5 second limit and says that a reading is historical while contact is paused.
  discuss: A weather balloon logs once a minute. Would a 5 second limit work for it? What limit would you pick, and why?
professional:
  steps:
    - Get a reading and compare `captured_unix_ms` in **Raw telemetry** with the moment the label changes.
    - Confirm the limit matches `MAX_AGE` in `src/main.rs` (5 s).
    - Read `Sample::age_ms` in the same file. Find what happens when the capture time is ahead of the receiver clock by less than 2 s, and by more than 2 s (`MAX_CLOCK_SKEW`).
  check: You confirmed the 5 s limit and can say both outcomes, up to 2 s ahead counts as age 0, and more than 2 s ahead is rejected.
  discuss: How would you add the payload's clock uncertainty to the sample format, so the ground can reason about it?
---
