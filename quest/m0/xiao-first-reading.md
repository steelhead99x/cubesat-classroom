# [S] Record a bench sample with Seeed XIAO

## Goal

Read light in lux from a Seeed XIAO board, cover the sensor, and record how the number changes. Label it "hardware bench".

## Plan

**You need:** a Seeed XIAO SAMD21, RP2040, ESP32-C3 or ESP32-S3, a USB-C data cable, a BH1750 light sensor module, four jumper wires and a computer with the Arduino IDE. A mentor checks the wiring before the USB cable goes in.

1. Write down the board name printed on the XIAO and on the sensor module.
2. Add your board to the Arduino IDE using its Getting Started page on wiki.seeedstudio.com. Upload the IDE's **Blink** example to prove the board, cable and port work.
3. Wire the BH1750: VCC to 3V3, GND to GND, SDA to D4 and SCL to D5. The XIAO runs at 3.3 V, so the sensor connects directly with no level shifter.
4. Open the [classroom sensor sketch](/firmware/classroom-sensors/classroom-sensors.ino). Leave `USE_TMP36` and `USE_BATTERY` set to `false`, then upload it.
5. Open the Serial Monitor at 115200 baud. Each second it prints a line such as `CSC1 light_lux=460`. Write down three readings.
6. Cover the sensor with your hand, then shine a phone torch on it. Write down one reading for each.

No BH1750? Upload only **Blink** and the IDE's serial example, and label the output "connection check", not a measurement.

### Check your work

Your notes show the board and sensor names, three readings in lux, a covered reading close to 0, and a torch reading far higher than room light.

### Next step

Add a TMP36 on A0 and a battery divider on A1, as the comment at the top of the sketch shows, and a mentor checks them. Turn on `USE_TMP36` and `USE_BATTERY` and send live readings to the station with `sensor-bridge`. See [Level 1 of the ground-station guide](/docs/ground-station.md#level-1-classroom-sensors). With the XIAO Expansion Board (103030356) and Grove sensors you can also [fly the Seeed XIAO bench CubeSat](/quest/m0/xiao-bench-cubesat.md).
