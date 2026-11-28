---
title: Follow the Doppler shift
patch: On frequency
order: 8
summary: Tune the CSC-R1P receiver pedal, then keep a passing satellite's signal in range as its frequency drifts.
minutes: 15
skill: Tuning and Doppler shift
tool:
  name: Satellite pedal trainer
  href: /#pedal-lab
  note: The pedal on the home page. The CSC-R1P is designed but not built yet, so the trainer is a simulation.
beginner:
  steps:
    - Do the three tasks shown above the pedal. Tap ENGAGE, tune to 145.800 MHz (the space station's radio downlink), then set GAIN and LEVEL.
    - Write down the frequency, gain and level that worked.
    - Answer the four **Predict, then test** questions under the pedal, then try each one. A red stage in the row of stages is where the signal is stopped.
    - Check that the ENGAGE light is on, then press **Start a pass**. As the satellite crosses, turn TUNE to keep the readout on **carrier heard**.
  check: You have your three settings and the percent of the pass you heard, from the result line.
  discuss: A siren sounds higher as it comes toward you and lower as it goes away. The satellite's signal does the same thing. What is moving, and what is changing?
intermediate:
  steps:
    - Before each pass, check the ENGAGE light. Only engaged seconds count, so a muted pass scores 0%. **Restart** turns ENGAGE off.
    - Set the TUNE step to 5 kHz and run a pass. Record the percent heard.
    - Switch the TUNE step to 1 kHz and run another pass. Record the percent heard, and the Doppler value at rise, at the highest point and at set.
    - Look at the chart under the result. The gold line is the satellite and the green band is what you could hear. Note where the gold line left the green band.
  check: You have two scores, three Doppler values in kHz, and where in the pass you lost the carrier.
  discuss: The receiver hears signals within 1.5 kHz of where it is tuned, and the signal arrives about 3.4 kHz high. Explain why 5 kHz steps miss the start of the pass.
professional:
  steps:
    - Estimate the largest Doppler shift with Δf = f × v ÷ c, using f = 145.8 MHz, the space station's speed of 7.66 km/s and c = 299,792 km/s. Compare it with the readout at rise.
    - Read `makePass` in `site/src/lib/pass.mjs`. Find the two conditions for **heard** and the extra conditions for **decoded**.
    - Run `cargo run --locked -- receiver-sim --track-doppler --seconds 660`, then again without `--track-doppler`. Count the snapshots that say `acquired` in each run.
  check: Your estimate is about 3.7 kHz, the readout at rise is a little lower because the satellite is not flying straight at you, and you named the conditions and the difference tracking makes.
  discuss: On the 70 cm band (about 435 MHz) the shift is three times bigger, about 11 kHz. What would you change on the pedal, or in software, to follow it?
---
