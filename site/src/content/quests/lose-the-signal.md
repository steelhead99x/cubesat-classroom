---
title: Lose the signal on purpose
patch: Signal lost
order: 3
summary: Cut contact in the middle of a picture burst, see what the ground kept, then get the link back.
minutes: 10
skill: Communication loss
beginner:
  steps:
    - Press **Take pictures**.
    - After two or three pictures arrive, press **Pause contact**. This is what happens when the satellite drops below the horizon.
    - Read the mission log. How many pictures made it down?
    - Press **Restore contact**, then press **Ask for a reading**.
  check: You wrote down how many pictures arrived before contact stopped, and the reading you got after you restored it.
  discuss: A satellite in low orbit is in view for about 10 minutes at a time. When it comes back, what would you ask for first, and why?
intermediate:
  steps:
    - Start a video burst. Pause contact after two or three frames.
    - Record how many frames arrived and the words the station uses for the burst.
    - Restore contact and send a sensors request. Record the reply time.
  check: Your notes show a burst marked incomplete with its frame count, then a sensor reply after you restored contact.
  discuss: Should the ground station keep an incomplete burst or throw it away? Give one reason for each choice.
professional:
  steps:
    - Start a burst and pause contact mid-group. Record the last frame number received before the group stalls.
    - Restore contact and send a sensors request. Check that its reply id is new.
    - Read the command handler in `src/classroom.rs`. Find where the payload drops a command that is older than 5 s (`REQUEST_LIFETIME_MS`) or whose id is one of the last 16 it handled.
  check: You recorded the stall point and the new request id, and you can say what each of the two drop rules protects against.
  discuss: Picture a "take a photo" command that waited in a buffer for a whole orbit and then ran. What could go wrong, and which of the two rules stops it?
---
