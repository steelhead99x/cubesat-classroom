# [S] Rehearse the demo without internet

## Goal

A second presenter can run the five-minute station demo with no internet, and can restart the station if it stops.

## Plan

1. While you still have internet, run `cargo build --locked` so every dependency is downloaded and compiled.
2. At a rehearsal you control, turn off Wi-Fi and unplug any network cable.
3. Start the station with `cargo run --locked --offline -- classroom` and open http://127.0.0.1:8080. Time how long it takes from pressing Enter to the first reading.
4. Follow the [demo run sheet](/docs/demo-run-sheet.md): a sensor reading, an 8-frame picture burst, then **Pause contact** and **Restore contact**.
5. Stop the station with Ctrl+C and start it again with the same command. Check that a new reading works.
6. Write the steps on one card. A second presenter runs steps 3 to 5 using only that card.

### Check your work

Your notes list the operating system, the exact start command, the seconds to the first reading, and whether the pictures, contact recovery and restart all worked offline. The second presenter finished without help.

### On the day

If the venue's internet is uncertain, bring the built laptop and a printed copy of the CAD drawing.
