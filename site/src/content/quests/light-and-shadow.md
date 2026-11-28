---
title: Light and shadow
patch: Eclipse
order: 5
summary: Take readings for a minute and work out when the light sensor reads zero, and why.
minutes: 10
skill: Patterns in data
beginner:
  steps:
    - Make a table with two columns, time and light.
    - Press **Ask for a reading** every 10 seconds for one minute. Add a row each time.
    - Circle the rows where light is 0 lx.
  check: Your table has at least six rows, and you circled every 0.
  discuss: The light sensor reads 0 when the satellite is in Earth's shadow. Where is the satellite then, compared with the Sun and Earth?
intermediate:
  steps:
    - Record time, light (lx) and temperature (°C) every 5 seconds for one minute.
    - Work out how many seconds the light stays on and how many it stays off.
    - Draw light against time on paper or in a spreadsheet.
  check: You measured about 20 s lit and 10 s dark, and drew the pattern.
  discuss: The practice cycle is 30 s. The International Space Station takes about 92 minutes to go around Earth and spends up to about 36 of them in shadow. What would that do to the battery and the temperature?
professional:
  steps:
    - Take a reading every second for 40 s and record `sequence`, light and temperature.
    - Work out the light rule from the sequence numbers and check it against `Sample::synthetic` in `src/main.rs`. In this demo the sequence is the time in seconds, like the station's `simulate` command. The installed classroom station counts requests instead.
    - Describe how you would replace the fixed 30 s cycle with an eclipse worked out from an orbit model.
  check: You stated the rule (lit at 460 lx when sequence mod 30 is below 20, otherwise 0) and showed it matches your data.
  discuss: What inputs would a real eclipse model need, such as the orbit, the Sun's position and the time, and where would you get each one for a real satellite?
---
