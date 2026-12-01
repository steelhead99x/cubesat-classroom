---
title: Follow the Doppler shift
patch: On frequency
order: 8
summary: "Tune the receiver pedal as the simulated signal drifts."
minutes: 15
skill: Tuning and Doppler shift
tool:
  name: Satellite pedal trainer
  href: /#pedal-pass
  note: "Desk simulation. Take a pencil and paper to record your scores."
beginner:
  steps:
    - "Choose **2 m**, turn on **ENGAGE**, and set **TUNE step** to 1 kHz."
    - "Press **Start a pass**. Use **+** and **−** to follow the signal. Use **Pause pass** if you need time to read."
  check: "Write down the percentage heard."
  discuss: "When did the frequency drift most from 145.800 MHz?"
intermediate:
  steps:
    - "Set **TUNE step** to 5 kHz. Check **ENGAGE**, then start the pass."
    - "Repeat with 1 kHz steps. Compare the scores and the gold line against the green band."
  check: "Two scores and one point where you lost the carrier."
  discuss: "Why can a 5 kHz step jump past the signal?"
professional:
  steps:
    - "In `pass.mjs`, find the conditions for `heard` and `decoded`."
    - "Use 1 kHz steps for a pass. Compare the percentages heard and decoded."
  check: "Explain one case when hearing the carrier does not mean decoding it."
  discuss: "Why might a weak signal be heard but not decoded?"
---
