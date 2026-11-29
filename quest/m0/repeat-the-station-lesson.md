# [S] Teach the two-relay lesson

## Goal

A teacher and one student group run the station on a computer, take a reading, bring back the 8 test pictures and recover from a lost link. A second group then explains which relay is the ground and which is the spacecraft, and gets the same results.

## Plan

**You need:** one computer with this repository and Rust (`bash docs/start.sh` installs both). No hardware, no account and, once it is built, no internet.

1. Start the station: `cargo run --locked -- classroom`. Open http://127.0.0.1:8080 in a browser on the same computer.
2. Draw the setup on the board. The station starts two relays: a **ground relay** (your side) and a **spacecraft relay** (the satellite's side). A simulated radio link joins them. **Pause contact** cuts that link, like a satellite dropping below the horizon.
3. Group 1 presses **Get sensor reading** and writes down temperature (°C), voltage (V) and light (lx).
4. Group 1 presses **Start video** and counts the frames. All 8 should arrive, one every 0.5 s.
5. Group 1 starts another burst and presses **Pause contact** after two or three frames. They write down the frame count the station shows. Then they press **Restore contact** and take a new reading.
6. Group 2 explains the drawing back to the class: which relay sends commands, which sends replies, and what **Pause contact** breaks. Then they repeat steps 3 to 5.
7. Write a crew log with crew nicknames only: the readings, the frame counts, and one instruction that confused someone.

### Check your work

Both groups have a reading with units, a full 8-frame burst, a partial burst (fewer than 8 of 8 frames), and a fresh reading after contact came back. Group 2 can point to the ground relay and the spacecraft relay on the drawing. Every result is labelled "desk simulation".

### Share it

Send the redacted crew log, one corrected instruction and one thing students found unclear, as the [contribution guide](/CONTRIBUTING.md) explains.
