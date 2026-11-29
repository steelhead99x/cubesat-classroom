# [M] Measure the full ASA rail frame

## Goal

Print a full Rev B frame in ASA and compare it, measurement by measurement, with the full PLA frame.

## Plan

1. Use the ASA profile and any setting change from the ASA coupon quest. Write down the filament lot.
2. Print `rev-b-rail-frame.stl` and remove the supports.
3. Take every measurement from the PLA frame quest: 6 overall widths, 4 rail lengths, 12 rail widths, rocking and bowing.
4. Put the ASA and PLA numbers in one table. Add a column for the difference.
5. Note corner lift and the surface left after support removal on each rail.

### Check your work

Your table compares every ASA measurement with its PLA one, marks each against the 100.0 ± 0.1 mm and 113.5 ± 0.1 mm limits, and ends with one sentence on whether ASA kept its size at full length as well as it did on the coupon.

## Required

- [ASA rail coupon](/quest/m0/asa-rail-coupon.md) - establishes whether the ASA print process can scale up.
- [Full PLA rail frame](/quest/m0/full-frame-fit.md) - provides the full-length PLA control.
