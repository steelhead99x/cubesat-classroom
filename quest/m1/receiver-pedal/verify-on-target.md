# [M] Verify the Rust bring-up firmware on the ESP32-S3 and the bench

## Goal

The review of #121 (8/10, LOW) found that the Rust bring-up firmware only has host tests and a cross-compiled ESP32-S3 build so far. Nobody has run it on the XIAO ESP32-S3 or measured the ADC, PLL or audio paths on real hardware. This quest records those measurements, each with the tool to use and a pass line, so the bench results can be checked against numbers. It doesn't block merging #121, and nothing in #121 claims these results.

Run it after [first power-up](/quest/m1/receiver-pedal/first-power-up.md) on the same assembled CSC-R1P and non-Sense XIAO ESP32-S3. Use the commands in the [Rust console guide](/firmware/csc-r1p-bringup/README.md). Record the board revision, the firmware commit (`git rev-parse HEAD`), the tool models and the raw console log with every row.

## Plan

### 1. On-target firmware (ESP32-S3)

| Measure | Tool | Pass |
| --- | --- | --- |
| Flash and boot | `espflash flash --monitor` over USB | The console boots to its prompt after 3 cold power cycles and 3 resets, with no panic or watchdog reset. `HELP` lists the commands. |
| RWX load segment (linker warning in #121) | `espflash` boot log, plus a 10-minute idle soak with `SAFE` every minute | No exception, reset or memory-protection fault during the soak. Record the warning text with the result. |
| Safe state after boot | `SAFE`; DMM on the bias-tee output and the XSMT net | Both expanders report `Ok(())`. The bias feed is below 0.1 V, and XSMT is low (audio muted). |
| Supply and rails | Current-limited 9 V bench supply; DMM | 5 V rail is 4.75 to 5.25 V. 3.3 V rail is 3.20 to 3.40 V. Record the idle current, which must stay under the supply limit you set. |

### 2. PLL (ADF4351 local oscillator)

| Measure | Tool | Pass |
| --- | --- | --- |
| 25 MHz reference | Frequency counter with a high-impedance (10×) probe at the loaded oscillator output | Within the fitted oscillator's datasheet tolerance, and never worse than ±50 ppm (25 MHz ±1,250 Hz). |
| Lock timing | Oscilloscope on MUXOUT during `PLL TEST 2M` and `PLL TEST 70CM` | MUXOUT starts low, rises within 100 ms of the command, and stays high while the monitor is on. The console reports lock. |
| LO frequency | Spectrum analyzer or frequency counter on LO MON, 50 Ω input or termination | `PLL TEST 2M` reads 145.800 MHz ±50 ppm (±7.3 kHz). `PLL TEST 70CM` reads 437.000 MHz ±50 ppm (±21.9 kHz). `PLL TEST 144000`, `146000`, `435000` and `438000` each read within ±50 ppm of the asked frequency. |
| LO level | Spectrum analyzer on LO MON, 50 Ω | One clear carrier, steady for the whole 5 s window. Record its level in dBm. No other spur within 20 dB of the carrier inside ±1 MHz. |
| Shutdown | Spectrum analyzer on LO MON; scope or DMM on CE | Within 5 s the carrier drops below the analyzer's noise floor, CE reads low (below 0.4 V), and the console reports the power-down result as `Ok`. Repeat on both bands. |

### 3. Receiver ADC (TLV320ADC3140)

| Measure | Tool | Pass |
| --- | --- | --- |
| Control wiring | `ADC CHECK` | Both status bytes (DEV_STS0, DEV_STS1) are read with no I²C error, and the console reports `shutdown=Ok(())`. Record both bytes. |
| Clocks | Oscilloscope (at least 100 MHz bandwidth) or logic analyzer (at least 100 MS/s) on FSYNC and BCLK at both the ADC and the XIAO during `ADC CLOCK TEST` | FSYNC is 192.000 kHz and BCLK is 12.288 MHz, each within ±100 ppm. There are exactly 64 BCLK cycles per FSYNC period. The FSYNC edge lines up with BCLK as TI's SBAA382 zero-offset note describes. The clocks stop within 5 s. |

### 4. Audio (digital I²S path, then analog)

| Measure | Tool | Pass |
| --- | --- | --- |
| Both I²S data paths | Logic analyzer, at least 100 MS/s, 4 channels (BCLK, FSYNC, ADC SDOUT, DAC DIN), Philips I²S decode, two 32-bit slots, during `AUDIO BUS TEST` | DAC DIN shows left `0x40000000` and right `0xc0000000`. The console reports an RX block and TX completion. The first two RX words match ADC SDOUT, with the slot order and one-bit shift correct. XSMT stays low throughout, and the result is `shutdown=Ok(())`. |
| Narrow FM, digital | RF signal generator through a shielded fixture: 1 kHz tone, ±3 kHz deviation, −60 dBm, on each band (`FM RF TEST 2M`, `FM RF TEST 70CM`); logic analyzer on DAC DIN | At least 364,800 frames in 2 s (95% of 384,000). There is no PLL unlock, DMA stall or underrun. Decoded DAC DIN slots carry a 1 kHz tone (±1%). The first frames after each start are silent. |
| Analog listening path | Audio analyzer, or a scope with FFT, on the line output into a 10 kΩ load. Needs the listening-mode firmware from [the receive-audio quest](/quest/m1/receiver-pedal/rx-audio-rust.md). | The 1 kHz tone is present with THD+N below 3%, and LEVEL changes it smoothly. When the RF source, clock or PLL is removed, the output mutes within 50 ms. Until that firmware exists, mark this row "not run". It isn't a failure. |

### 5. Record

Save a table with one row per measurement: measured value, pass or fail, tool, and a screenshot or capture file. Add the board and firmware revisions and the raw console log. Then link the record from the [prototype evidence record](/quest/m1/receiver-pedal-prototype.md). A failing row gets its own issue naming the firmware or board change it needs.

### How to check

- [ ] Every row in sections 1 to 4 has a measured value, a tool and a pass, fail or "not run" result, plus a capture.
- [ ] The record names the board revision and the exact firmware commit that was flashed.
- [ ] The PLL, ADC and audio rows pass on both bands, or each failure has an issue linked.
- [ ] `quest --root . check` exits 0.

## Required

- [Assembled pedal bring-up](/quest/m1/receiver-pedal/first-power-up.md) - the rails, panel and expanders are already checked on this board.
