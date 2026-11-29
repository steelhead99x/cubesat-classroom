# [S] Give every hands-on M0 quest real parts, real numbers and a done check

## Goal

The M0 quests a class does with its own hands, the first readings, the station lesson, the offline rehearsal, the balloon log, the sensor trace and the Rev B print quests, each list the parts, give numbered steps with real values, and end with a "Check your work" a learner can tick. Every value matches the repository's code or hardware notes.

## Plan

1. Rewrite `arduino-first-reading`, `xiao-first-reading` and `pi-first-reading` around one concrete reading each: a 10 kΩ potentiometer on an Uno (0 to 1023 counts, 5 V), a BH1750 on a XIAO through the classroom sensor sketch (`CSC1 light_lux=…`, 115200 baud), and the Pi's CPU temperature (millidegrees) logged with `balloon-log`.
2. Rewrite `repeat-the-station-lesson`, the first quest for a computer-only class, with the real buttons, `http://127.0.0.1:8080`, the ground and spacecraft relays, and a check.
3. Add steps and checks to `demo-offline-rehearsal`, `balloon-ground-log` (status values `ok`, `_stale`, `_error` from `src/balloon.rs`) and `trace-sensor-fixtures` (the "A sensor input is unavailable." reply from `src/classroom.rs`).
4. Rewrite the six Rev B print quests with the real part sizes from `hardware/ARCHIVE.md` (26 × 26 × 20 mm coupon, 100 × 100 × 113.5 mm frame, 93.3 × 93.3 × 4.4 mm plates, 9 mm rails, 0.35 mm clearance) and the CubeSat Design Specification limits (100.0 ± 0.1 mm, 113.5 ± 0.1 mm). Point them at `hardware/ARCHIVE.md#rev-b-rail-fit-set`, where the Rev B notes now live.
5. Leave the game quests, the mentor quests and the receiver quests as they are. They already list parts, steps and checks.

### How to check
- [ ] `quest --root . check` exits 0.
- [ ] Every rewritten quest ends with a "Check your work" section.
- [ ] Every button label, command, file name and number in the rewritten quests appears in the code or hardware notes it names.
- [ ] Not merged without Kyle's OK.
