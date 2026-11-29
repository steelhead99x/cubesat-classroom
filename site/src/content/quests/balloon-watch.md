---
title: Balloon Watch
patch: Pressure log
order: 18
summary: "Predict a pressure reading and check your error."
minutes: 6
skill: Pressure and prediction
tool:
  name: Balloon Watch
  href: /games/balloon-watch/
  note: "Use sample readings at your desk. No balloon is needed."
beginner:
  steps:
    - "Press **Open prediction round**. Enter 998 hPa and press **Lock prediction**."
    - "Enter 995 hPa as the observed reading. Press **Share reading**."
  check: "Subtract the two readings to find your error."
  discuss: "What made this prediction close enough?"
intermediate:
  steps:
    - "On paper, use 1,005 and 1,000 hPa as readings one minute apart. Predict the next minute."
    - "Lock your prediction. Share 993 hPa as the sample reading and calculate your error."
  check: "Check whether the error is at most 5 hPa."
  discuss: "What did you assume about the pressure change?"
professional:
  steps:
    - "Make a sample CSV with a `pressure_pa,status` header and a last row of `99450,ok`."
    - "Open a round and load the CSV. Check how the game converts Pa to whole hPa."
  check: "Your conversion agrees with the reading field."
  discuss: "How much precision is lost when you round?"
---
