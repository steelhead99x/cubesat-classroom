# [M] Compare a balloon bench log with flight data

## Goal

A crew logs one minute of pressure and temperature on the bench, logs a second minute with one input cut on purpose, plots both with the gaps left visible, and compares the shape with real balloon flight data. A teacher checks the result against the [balloon lab](/docs/balloon-lab.md).

## Plan

**You need:** a computer with this repository and Rust. With hardware, add an instructor-approved pressure and temperature sensor, such as a BME280, that writes `pressure_pa` (pascals) and `temperature_mc` (thousandths of a °C) into one folder. Without hardware, use the fixture files in the balloon lab and label every result "desk simulation".

1. Write down the sensor model, where it sits on the bench, and a reference reading from another thermometer or barometer if you have one.
2. Log 60 samples: `cargo run --locked -- balloon-log --sensor-dir ./sensors --output ground-run.csv --samples 60`. It writes one row a second.
3. Log a second run to `cut-run.csv`. Halfway through, under the instructor's eye, unplug the sensor adapter or stop the fixture touch loop for about 10 s, then reconnect. Write down the time you cut it.
4. Open both files in a spreadsheet. Plot `pressure_pa ÷ 100` as hPa and `temperature_mc ÷ 1000` as °C against elapsed seconds. Leave empty cells empty, so the gap shows.
5. Find the cut in `cut-run.csv`. The status column should say `pressure_stale`, `temperature_stale` or an `_error` value during the gap, then go back to `ok`. A reading stops counting after 5 s without an update.
6. Open the May 18, 2026 balloon flight in the [Teachers in Space flight-data archive](https://www.tis.org/flightdata). Sea-level pressure is about 1013 hPa. Find the lowest pressure in the flight data and compare it with your bench line.

### Check your work

You have two CSV files with 60 readings each, two charts with units on both axes, a visible gap in the cut run whose start matches the time you wrote down, and one sentence on how the flight pressure differs from your flat bench line. Every result is labelled "hardware bench" or "desk simulation".

### Share it

Share the charts, the sensor model, the run date and one limitation of your setup with your crew nickname. Share the CSV only if it holds no personal details.
