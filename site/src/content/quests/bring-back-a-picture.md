---
title: Bring back a picture
patch: First picture
order: 2
summary: Start the test camera and count how many of its 8 frames reach the ground.
minutes: 5
skill: Data return
beginner:
  steps:
    - Press **Take pictures**. The camera sends 8 small pictures, one every half second.
    - Watch the white square. It moves one step to the right in each picture.
    - When it stops, read the count under the picture, such as "8 of 8 frames".
  check: You wrote down how many pictures arrived out of 8.
  discuss: The camera sends 8 small pictures instead of one big one. If the signal drops halfway, which way leaves you with more to look at?
intermediate:
  steps:
    - Press **Start video** and watch the log. It reports the time the whole burst took.
    - Record the number of frames, the total time in seconds and the time between frames.
    - Sketch where the marker was in the first frame and in the last frame.
  check: You recorded 8 frames, a total time of about 3.5 s (7 gaps of 0.5 s) and 0.5 s between frames.
  discuss: If each frame were 20 kB, how many kB per second would the burst need? Show your working.
professional:
  steps:
    - Start a video request. The reply is one MoQ group on `exchange.v1`, a JSON header frame, then 8 JPEG frames 500 ms apart.
    - When the group completes, copy the size of each frame and the total from the log. The sizes are the browser's estimate at JPEG quality 75, the same quality the station uses.
    - Work out the average bit rate in kbit/s (bytes × 8 ÷ 1000 ÷ seconds) and compare it with the figure in the log.
  check: You have the 8 frame sizes, the total in bytes and your own bit-rate estimate, with working, within 10% of the log's figure.
  discuss: Each frame here decodes on its own. H.264 video sends most frames as changes from the one before. Which survives a lossy radio link better, and what does it cost in bytes?
---
