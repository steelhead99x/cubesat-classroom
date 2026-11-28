---
title: Who may transmit?
patch: Band rules
order: 10
summary: Use the rule finder on cubesat.app to see how the same 915 MHz radio can be allowed, need a licence, or not be allowed.
minutes: 10
skill: Radio rules
tool:
  name: Bands on cubesat.app
  href: https://cubesat.app/learn/spectrum
  note: Reference information about US rules, not legal advice. Nothing here transmits.
beginner:
  steps:
    - Open Bands and find **Which rule am I under?**.
    - Pick the first radio in the list. Read the four rule cards below it. Which ones say **Fits**?
    - Turn on **Licensed operator in charge**. Does the amateur radio card fit now? Read its reasons, change the other switch it asks for, and check again.
  check: For the same radio you wrote down one rule that fits, one that does not, and the two switches the amateur card needed.
  discuss: Everyone nearby shares the same radio waves. Why do we need rules about who may send?
intermediate:
  steps:
    - Pick **Licensed ham, 125 kHz, open messages**. Turn on **Messages encrypted** and read the amateur radio card again.
    - Pick **Wi-Fi HaLow, 1 MHz channel**. Write down which rule it fits.
    - Find a card marked **Unverified**. Write down the measurement it asks for.
  check: You explained why encryption changes the amateur result, named the rule HaLow fits, and named the measurement one card needs.
  discuss: Anyone may listen to any band, but only a licensed operator may transmit on amateur bands, and amateur messages may not be encrypted. Why are the rules for sending so much stricter than for listening?
professional:
  steps:
    - Each card names the FCC rule it checks, Part 15.247, Part 15.249 or Part 97. Open those sections in 47 CFR on ecfr.gov.
    - Choose one preset. For each card, write the limit it checks (bandwidth, power, antenna gain, encryption or licence) and the line of the rule it comes from.
    - Find one thing the rule finder assumes that a real radio could get wrong, such as antenna gain or duty cycle, and the measurement that would test it.
  check: Your trace cites a rule section for each card, and you named one assumption and how you would measure it.
  discuss: The app says **Unverified** instead of guessing when a measurement is missing. When should a tool refuse to give an answer?
---
