# [S] Log one bench reading with Raspberry Pi

## Goal

Log one minute of the Raspberry Pi's own CPU temperature to a CSV file, make it change on purpose, and label it as the CPU, not the room.

## Plan

**You need:** a Raspberry Pi 3, 4, 5 or Zero 2 W running Raspberry Pi OS, with this repository cloned and Rust installed (`bash docs/start.sh` does both). If the board says **Pico**, it is a microcontroller: use [Read one sample with Arduino](/quest/m0/arduino-first-reading.md) with a Pico example instead.

1. Write down the Pi model (`cat /proc/device-tree/model`) and the OS version (`cat /etc/os-release`).
2. Read the CPU temperature once: `cat /sys/class/thermal/thermal_zone0/temp`. The number is in thousandths of a degree, so 48312 means 48.3 °C.
3. In one terminal, start the bridge: `cargo run --locked -- sensor-bridge --out run/sensors --map temp_mc=/sys/class/thermal/thermal_zone0/temp`.
4. In a second terminal, log 60 samples, one a second: `cargo run --locked -- balloon-log --sensor-dir run/sensors --output pi-run.csv --samples 60`.
5. Halfway through, make the CPU work harder, for example by opening a web browser. Note the time you did it.
6. Open `pi-run.csv` and find the lowest and highest temperature.

See [the Raspberry Pi section of the ground-station guide](/docs/ground-station.md#raspberry-pi-without-an-arduino) for more.

### Check your work

You have `pi-run.csv` with 60 readings, the Pi model, the lowest and highest CPU temperature in °C, and a note of when you loaded the CPU. The file is labelled "Pi CPU temperature, hardware bench", not room temperature.

### Next step

Share the CSV with your crew nickname, the Pi model and the OS version, so another class can repeat the run and compare.
