# Mission Control: fly the bench CubeSat as a crew

Mission Control is a four-player game for one classroom. A crew flies a CubeSat through one pass over the ground station. Every command and every telemetry line goes over Media over QUIC (MoQ), through the same two local relays as the [classroom station](ground-station.md). The spacecraft is either a real [bench CubeSat](bench-cubesats.md) on a USB cable or a simulated FlatSat that answers in the same line format.

```sh
cargo run --locked -- mission                          # simulated FlatSat, this computer only
stty -F /dev/ttyACM0 115200 raw -echo                  # once per plug-in, on Linux
cargo run --locked -- mission --device /dev/ttyACM0    # the real bench CubeSat
cargo run --locked -- mission --lan                    # let phones on the classroom network join
```

Open <http://localhost:8090/>. Pick a station on each screen, or pick "All four stations on this screen" for one projector.

## The stations

| Station | Job | What it touches |
| --- | --- | --- |
| Flight director | Starts the pass, sends each alarm to the right station, says GO or NO GO for the photo | Alarm routing, GO card |
| Comms | Points the antenna, follows the Doppler shift, gets the link back after a dropout | Antenna, receiver, `PING`, `STATUS` |
| Power and attitude | Keeps the battery alive, sets the telemetry rate, stops a tumble | `SAFE`, `NOMINAL`, `RATE 1/5/10`, detumble |
| Payload | Takes science readings, asks for the photo, flags bad data | `SENSE`, `PHOTO`, `DOWNLINK` |

The first alarm arrives within about 10 seconds of acquisition of signal (AOS). Faults are low battery, tumbling, lost link and sensor dropout. Each one has a symptom, a short procedure and an owner. A fast, correct call by the flight director scores more. A wrong call costs points.

## What is real and what is a model

Status: the simulated FlatSat is tested end to end. The bench path is tested against the firmware's line format only. It has not yet been run with a real board, so the first hardware run is a test, not a lesson.

- **Real on the bench:** the commands, the replies, `ACK`/`NAK`, the readings, the stored-data dump after AOS, the 64-reading store, safe mode and the board's own lights. The XIAO ESP32-S3 Sense also takes a real photo. The Arduino refuses `DOWNLINK`, so the photo step is skipped there.
- **Real on the bench, if the board sees it:** a gyro reading over 20 °/s raises a tumble alarm, and two readings without `light_lux` raise a sensor dropout.
- **Game models:** the battery, the antenna, the receiver and the pass geometry. A bench board runs on USB power, so the station models the battery and tells the board to go to `SAFE` when the model drops below 28%. Faults the station has to make up are labelled "station-made", and the flight director gets a "Chaos:" prompt to make it physical (cover the light sensor, spin the board gently on the desk).
- Every reading is labelled "desk simulation" or "hardware bench", and so is the crew log you can save.

The pass runs faster than real time. A real pass straight overhead from a 400 km orbit lasts about 10 minutes, the orbit takes about 92.6 minutes, and up to about 36 minutes of each orbit is in Earth's shadow.

## Safety

- The server listens on `127.0.0.1` unless you add `--lan`. With `--lan` it accepts only private network addresses, a private IPv4 host name, `classroom-*.cubesat.app` or `*.local`, and other screens need the crew code it prints. Eight wrong codes lock that address out for a minute.
- Requests from another site are refused (Origin check), the API is rate limited, and every station has a 0.7 s cooldown with at most 4 commands waiting.
- Only a fixed list reaches the board: `PING`, `SENSE`, `STATUS`, `SAFE`, `NOMINAL`, `PHOTO`, `DOWNLINK`, `AOS`, `LOS` and `RATE 1`, `5` or `10`. The relay side checks the list again and allows at most 4 commands a second. There are no motor, heater or power-rail commands, and `NOMINAL` is refused while the battery model is low.
- Both MoQ relays bind to loopback. Nothing is published to moq.pro or any public relay, and the photo is served only to screens that passed the checks above.
- Don't put Mission Control on the public internet or behind a tunnel.
