# [M] Fly one pass as a Mission Control crew

## Goal

Four learners fly the bench CubeSat, or the simulated FlatSat, through one pass with Mission Control. Every command and reply goes over the two local MoQ relays. The crew recovers every fault, brings back the science readings and the photo, and saves a crew log labelled with where the data came from.

## Plan

**Time:** 40 minutes. **Group:** 4 learners, or up to 8 in pairs. **Bring:** one computer with this repository, and phones or laptops on the classroom network if each station gets its own screen. A bench CubeSat from the [bench CubeSat guide](/docs/bench-cubesats.md) is optional. No login is needed.

Read [Mission Control](/docs/mission-control.md) first.

1. **Start the station.** Run `cargo run --locked -- mission`. With a bench CubeSat, set the port speed with `stty -F /dev/ttyACM0 115200 raw -echo` and add `--device /dev/ttyACM0`. Add `--lan` only on the classroom network, and give the crew code to the other screens.
2. **Pick stations.** Each learner opens <http://localhost:8090/> (or the address the station prints) and picks flight director, comms, power and attitude, or payload.
3. **Fly pass 1, "First light".** The flight director starts the pass. Comms points the antenna and follows the Doppler shift. Each alarm goes to its owner, who follows the procedure on the card.
4. **Fly pass 2, "Into the shadow".** Watch the battery through eclipse. Write down when the craft went to `SAFE` and why.
5. **Fly pass 3, "Grazing pass".** Low elevation and a short pass. Plan who does what before AOS.
6. **Save the crew log** from the debrief after each pass.

### How to check

- [ ] The crew log names the data source: "desk simulation" or "hardware bench".
- [ ] At least one pass ended with no open fault and all science readings.
- [ ] The log shows the stored readings coming down after AOS.
- [ ] Each learner can say which station owned each fault and what fixed it.
- [ ] `cargo test --locked mission` passes.

### Talk it over

- Why does the craft keep storing readings when nobody can hear it?
- The station refused `NOMINAL` while the battery was low. Who should be allowed to override that on a real mission?
- Which alarms were made up by the station, and which came from the board? How could you tell?

### Next step

For the hardware bench run, first fly the [Arduino bench CubeSat](/quest/m0/arduino-bench-cubesat.md) or the [Seeed XIAO bench CubeSat](/quest/m0/xiao-bench-cubesat.md) on the Serial Monitor, so the crew knows what each line means.
