# Developer guide

This page holds the setup and technical details that used to be in the top-level [README](../README.md). The README is kept short and plain for learners, teachers and families. Everything for helpers and developers is here and in [CONTRIBUTING.md](../CONTRIBUTING.md).

> **Status: work in progress.** This is an early, volunteer-run project. Everything here runs as a desk simulation or a bench test. Nothing has flown, no flight is booked, and no radio hardware in this repository has been reviewed for on-air use. Expect breaking changes.

The Summer 2027 briefing describes the project's goals for teacher training and classroom access. The [fork guide](fork-guide.md) shows how to adapt the kit for a class, club, or mission. [Mission briefing](https://hikd.ai/tis/) · [Brand kit (review access)](https://hikd.ai/tis/brand/)

[![From a 915 MHz downlink to every student's screen: a CubeSat or sensor sends telemetry, classroom relays hear it, repeats are dropped by sequence number, a MoQ relay fans the telemetry.v1 track out, and phones, browsers and LoRa boards receive it](images/915-to-students.png)](images/915-to-students.svg)

*How CubeSat Classroom telemetry could reach student devices; the steps marked planned are not built or measured yet.*

## What works today, and what is planned

| Works today (simulation or bench) | Planned, not built or not verified |
| --- | --- |
| Ground station on localhost: commands, simulated sensors, test video over Media over QUIC | Over-the-air operation with a licensed station |
| Desk simulation of a cleartext 915 MHz frame, plus a telemetry-first fan-out on loopback | A beta LoRa OLED board, and any measured classroom fan-out |
| Pass prediction from TLEs, suborbital flight-profile desk simulation | Any balloon, suborbital or orbital flight |
| Sensor bridge for Arduino, XIAO and Raspberry Pi readings | Classroom fan-out and relay mesh between schools (not measured) |
| Browser lessons and games, Expo mobile app (offline) | Hosted real-time intelligence quest guide, adult sign-in and paid plans (proposals only) |
| [Printable 1U frame](../hardware/amsat-cubesatsim/README.md): AMSAT's CubeSatSim frame with a 100% printed plate for an Arduino Uno R3 and Nano 33 BLE Sense. Nearly verified: the design checks pass and the last print-and-fit checks are wrapping up. Frame by AMSAT; payload plate modeled on the Teachers in Space Multiplate | A fully assembled frame with both boards fitted |
| | [Bench CubeSats](bench-cubesats.md) for Arduino and Seeed XIAO: firmware and guide written, not yet compiled with the board packages or run on hardware |

## Who it's for

CubeSat Classroom is written for learners 13 and up, and for the teachers, guardians and mentors who guide them. Every level of learning and experience is welcome, from a first question to decades of engineering, teaching or radio work.

- **No account is needed** for the browser lessons, the mobile app or the local ground station.
- **To join the project** (comment, share a crew log, propose a change), use an account on a hosted Git service: GitHub, GitLab.com or Codeberg. Self-hosted Git servers are not supported. The main repository is on GitHub today, but you are not locked in to it. Work from a fork or mirror on the host you prefer and send a link to your branch, or a patch.
- **Students** may use their own account if they are old enough under that host's terms. GitHub, for example, requires users to be at least 13.
- **Teachers, guardians and mentors** can use their own accounts to guide the lessons and the project: they open issues, review changes and share results for their crew. Younger learners take part only alongside one of these adults, who stays for the whole activity and never shares a login with anyone under 13. Younger learners never need an account of their own. The [mentor quests](../quest/README.md#mentor-quests) show how.

## Run the ground station on your computer

Start with [Make first contact](https://cubesatclass.org/quests/first-contact/). The browser exercise uses simulated data and needs no account or hardware.

The Rust ground station runs on macOS, Linux, and Windows via WSL (Windows Subsystem for Linux).

- [Start with Grok, Claude, Codex or another real-time intelligence tool](quick-start.md#with-a-real-time-intelligence-tool).
- Or run the guided installer in your terminal.

```sh
curl -fsSL https://cubesatclass.org/start.sh | bash
```

If that address asks for a password, the site is in private preview: clone this repository and run `bash docs/start.sh` instead.

The starter walks you through setup. Open the loopback address it prints. The station uses two local Media over QUIC relays to send commands and return readings and video.

To run the same checks as CI from a clone:

```sh
cargo fmt --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked
(cd site && npm ci && npm run build && npm test)
(cd mobile && npm ci && npm run typecheck && npm run lint)
```

[Five-minute demo run sheet](demo-run-sheet.md) · [Printable quick start](../output/pdf/cubesat-classroom-quick-start.pdf) (rebuild with `cargo run --locked -p printouts --bin quick-start-pdf`)

## Labs and quests

| Start with | What to do |
| --- | --- |
| [Browser lessons](https://cubesatclass.org/quests/) | Short browser lessons at three levels, each with a click-through checklist and a tutor prompt. |
| [Bench CubeSats](bench-cubesats.md) | Build a one-vendor classroom CubeSat from an Arduino Nano 33 BLE Sense Rev2, or from a Seeed XIAO with Grove sensors. Deploy it, lose and regain the signal, and bring back stored readings or a photo. |
| [Mission Control](mission-control.md) | Four stations (flight director, comms, power, payload) fly the bench CubeSat, or a simulated FlatSat, through one pass over two local MoQ relays. Recover from low battery, tumbling, a lost link and a sensor dropout. `cargo run --locked -- mission` |
| [Ground station build guide](ground-station.md) | Connect classroom sensors, predict a pass, or plan a receive-only station. |
| [Print a 1U CubeSat](../hardware/amsat-cubesatsim/README.md) | AMSAT's CubeSatSim frame with a printed payload plate for an Arduino Uno R3 and Nano 33 BLE Sense. Three Bambu Studio projects, 100% printed, no screws. Nearly verified. |
| [Hardware](../hardware/README.md) | The AMSAT-forked frame, the Teachers in Space frame it credits, and the CSC-R1 receiver board. |
| [Suborbital flight plan](suborbital-flight-plan.md) | Get a classroom sensor kit ready for a suborbital research flight, using public information. Predict the flight with `flight-profile`. |
| [Flight heritage quests](../quest/README.md#flight-heritage-and-the-suborbital-research-flight) | Learn from the Perlan 2 glider and the ISS, then compare all three rides. |
| [Balloon lab](balloon-lab.md) | Compare classroom pressure and temperature with archived flight data. |

The [quest board](../quest/README.md) includes demo rehearsals, sensor tests, and hardware reviews. Share settings, measurements, and what another crew should check next. [Contribution guide](../CONTRIBUTING.md)

## Rust tools

The ground station (`src/`) and the design-review budgets (`crates/mission-budget/`) are one Cargo workspace. Still in progress: the budgets are planning numbers for review, not measurements or flight predictions.

```sh
cargo run --locked -- link-budget hardware/rf-example.json   # downlink sensitivity exercise
cargo run --locked -- energy-budget                          # battery budgets for the station and balloon payloads
cargo fmt --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked
```

Run `cargo run --locked -- --help` to list every subcommand. They fall into three groups:

- **Offline calculators:** `passes` (SGP4 pass prediction from a TLE file), `flight-profile`, `link-budget`, `energy-budget`, and `downlink-sim`. Each has `--json` except where noted. `downlink-sim` is a virtual 915 MHz loss exercise, not a radio test.
- **Local station:** `classroom`, `relay`, `simulate`, `publish-sensors`, `read-telemetry`, `live-feed`, `read-live`, and `verify-video`. The `classroom` and `relay` servers listen on loopback only. `live-feed` publishes a desk-simulated downlink onto Media over QUIC tracks. The client contract is [docs/client-contract.md](client-contract.md).
- **Sensors:** `sensor-bridge` and `balloon-log`.

None of them transmit on radio. The website and Worker (`site/`), the mobile app (`mobile/`) and the CAD and PDF generators stay in their own languages for now.

## Project links

[Classroom site](https://cubesatclass.org/) · [CubeSat Club](https://cubesatclass.org/volunteer/) · [Mobile template](../mobile/README.md) · [Mission and radio design](mission.md)

## Radio and safety

- This repository does not transmit on its own. The station and demos use loopback relays and simulated or recorded data.
- Transmitting on amateur bands requires a licensed control operator. Students take part under that operator.
- Amateur use stays open: telemetry must be identified with the station call sign, and messages must not be encrypted or obscured (in the US, 47 CFR 97.113(a)(4) and 97.119). The encrypted frame mode in the companion [moq-subghz](https://github.com/steelhead99x/moq-subghz) bench is for non-amateur bench work only and must be off on amateur frequencies. The 915 MHz desk simulation in this repository is cleartext only. A beta LoRa board path is documented in [docs/downlink.md](downlink.md); it does not transmit.
- Any flight proposal needs an independent spectrum review and authorization. See [docs/mission.md](mission.md).
- Never publish student names, schools, locations or contact details. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Credits

Volunteer site work and the mission briefing are by [hikd.ai](https://hikd.ai/). The ground station uses open-source Media over QUIC (MoQ) libraries. See the [README](../README.md#credits) for the frame credits.
