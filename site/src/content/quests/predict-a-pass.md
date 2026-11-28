---
title: Predict a space station pass
patch: Sky watcher
order: 9
summary: Use orbit data to find when the International Space Station next crosses your sky, and where to look.
minutes: 10
skill: Orbits and timing
tool:
  name: Passes on cubesat.app
  href: https://cubesat.app/learn/passes
  note: Predictions from orbit data, not sightings. Use a nearby town centre or landmark, not your home. The app forgets the location when it closes.
beginner:
  steps:
    - Open Passes. Type the latitude and longitude of a nearby town centre, then press **Use this location**.
    - Press the button that downloads orbit data for the space station.
    - Look at the next pass. Write down the time it rises, the compass direction it rises from, and its highest angle above the horizon in degrees. 0° is the horizon and 90° is straight up.
  check: You have a time, a compass direction and a highest angle for one pass.
  discuss: Just after sunset you can sometimes see the station as a bright, steady dot crossing the sky in a few minutes. Why can't you see it in the middle of the day?
intermediate:
  steps:
    - Copy every pass for the next 48 hours into a table with rise time, highest angle and duration in minutes.
    - Work out the time from the start of one pass to the start of the next.
    - Look for a pattern between highest angle and duration.
  check: Every pass is in your table, and you wrote the pattern in one sentence, such as "higher passes last longer".
  discuss: The station goes around Earth about every 92 minutes, but you do not get a pass every 92 minutes. Earth turns under the orbit about 23° each lap. Use that to explain the gaps.
professional:
  steps:
    - Note the age of the orbit data (the TLE) the app shows. Refresh it and see whether the times move.
    - On a computer with the ground station, run `cargo run --locked -- passes --tle amateur.tle --satellite ISS --lat <lat> --lon <lon> --hours 48` with the same coordinates. The repository quest `quest/m0/predict-a-pass.md` shows how to get the orbit file.
    - Compare the two lists pass by pass, in seconds. The station's tool skips passes whose highest point is below 10° (`--min-elevation`), so leave those low passes out of the app's list too, or add `--min-elevation 0`.
  check: You have a side-by-side table with the difference for each pass, and a reason for any difference over a minute.
  discuss: Both tools use the SGP4 orbit model. List what could still make them disagree, and what could make both of them wrong, such as an old TLE or a reboost burn.
---
