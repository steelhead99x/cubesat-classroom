# [S] Read one sample with Arduino

## Goal

Read one value from an Arduino Uno, change something on purpose, and explain why the number moved. Label it "hardware bench".

## Plan

**You need:** an Arduino Uno R3 (or a compatible board), its USB cable, a 10 kΩ potentiometer, three jumper wires, a breadboard and a computer with the Arduino IDE. A mentor checks the wiring before the USB cable goes in.

1. Write down the board name printed on it, the USB cable and the potentiometer value.
2. Wire the potentiometer as the **AnalogReadSerial** example shows: one outer leg to 5V, the other outer leg to GND, and the middle leg to A0.
3. In the IDE, open **File → Examples → 01.Basics → AnalogReadSerial**. Choose **Tools → Board → Arduino Uno** and the right port, then press Upload.
4. Open the Serial Monitor at 9600 baud. Write down two numbers. Label them "raw counts", because the Uno turns 0 to 5 V into a whole number from 0 to 1023.
5. Turn the knob all the way one way, then the other. Write down the lowest and highest numbers you see.
6. Work out the voltage for one of your readings: counts × 5 ÷ 1023. A reading of 512 is about 2.5 V.

No parts? Do [Teach the two-relay lesson](/quest/m0/repeat-the-station-lesson.md) with the simulated station instead.

### Check your work

Your notes show the board name, two readings labelled "raw counts", the lowest and highest values (close to 0 and 1023), and one reading turned into volts with your working.

### Next step

With a mentor checking the wiring first, wire a TMP36 to A0, a battery divider (two 100 kΩ resistors and a 100 nF capacitor) to A1 and a BH1750 light sensor to the I2C pins. The station needs all three. Set `USE_TMP36` and `USE_BATTERY` to `true` at the top of the [classroom sensor sketch](/firmware/classroom-sensors/classroom-sensors.ino) and send live readings to the station with `sensor-bridge`, as [Level 1 of the ground-station guide](/docs/ground-station.md#level-1-classroom-sensors) shows. The Uno's SDA and SCL pins are 5 V, so use a 5 V-tolerant BH1750 module or a level shifter. With a Nano 33 BLE Sense Rev2 (ABX00069) you can instead [fly the Arduino bench CubeSat](/quest/m0/arduino-bench-cubesat.md), which needs only one jumper wire.
