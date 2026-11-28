---
title: Catch the Pass
patch: Packet catcher
order: 6
summary: Point a ground antenna at a passing satellite and pick a radio setting that still works when it is low in the sky.
minutes: 15
skill: Tracking and radio links
tool:
  name: Catch the Pass
  href: /games/catch-the-pass/#step-track
  note: A game. It simulates a LoRa CubeSat on 915 MHz, sped up about 15 times so a pass fits in under a minute.
beginner:
  steps:
    - Play level 1, **First light**. Keep the circle on the satellite. The signal bar turns green while you are catching packets.
    - Write down your packets and stars. One star unlocks the next level.
    - Play level 2, **Low pass**. The satellite stays close to the horizon. Play once on **Fast** and once on **Far**.
  check: You have a score for each level, and you know which setting caught more packets on the low pass.
  discuss: The space station flies about 420 km up. When it is 10° above the horizon it is about 1,500 km away, more than three times farther than straight overhead. Why does that make its signal weaker?
intermediate:
  steps:
    - Play **Low pass** twice, once on **Fast** the whole time and once on **Far** the whole time. Record the packets caught each time.
    - Play level 4, **Into the shadow**. It starts with the battery at 40%. When the satellite enters Earth's shadow, watch the battery and press **Sending** to rest the radio before it runs out.
    - Make a table with level, setting, packets caught and lowest battery percent.
  check: Your table has at least three runs, and you can finish this sentence with a number from your table, "Far beats Fast when…".
  discuss: Far reaches weaker signals, but each packet takes longer to send at the same power. What does a slow packet cost a satellite that is in shadow?
professional:
  steps:
    - Read `SF` and `packetEnergy` in `site/src/games/catch-the-pass/logic.mjs`. Fast, Middle and Far are LoRa spreading factors 7, 9 and 12. Their decode floors are -7.5, -12.5 and -20 dB SNR, the figures in Semtech's SX127x datasheet.
    - Work out the extra margin Far gives over Fast in dB, and how many times more energy a Far packet costs in the game.
    - A real 20-byte LoRa packet at 125 kHz bandwidth takes about 57 ms at SF7 and about 1.32 s at SF12. Work out the real energy ratio and compare it with the game's.
    - Play **Low pass**. Near the horizon, switch settings and see which one the signal bar can still decode.
  check: You have the 12.5 dB margin, the game ratio (about 5×) and the real ratio (about 23×), with working, and one thing you saw in the game that matches them.
  discuss: The game shortens SF12 airtime so a pass fits in a minute. Which of your conclusions would still hold with real airtime, and which would change?
---
