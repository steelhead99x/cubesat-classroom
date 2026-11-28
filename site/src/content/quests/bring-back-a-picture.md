---
title: Bring back a picture
patch: First picture
order: 2
summary: "Count the frames sent by the test camera."
minutes: 5
skill: Data return
beginner:
  steps:
    - "Press **Take pictures**."
    - "Watch the white square move. Copy the final frame count."
  check: "You have a count out of eight."
  discuss: "What changed from the first picture to the last?"
intermediate:
  steps:
    - "Press **Start video**."
    - "Copy the frame count and interval from the log. Calculate the time between the first and last frames."
  check: "Your calculation uses seven intervals for eight frames."
  discuss: "Would a longer interval make motion look smoother or choppier?"
professional:
  steps:
    - "Press **Start video**. Copy the approximate byte total and group ID from the log."
    - "Calculate the average kbit/s using the time for the complete burst."
  check: "Compare your result with the log estimate."
  discuss: "Why might eight JPEGs be useful when one frame is lost?"
---
