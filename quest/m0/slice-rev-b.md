# [S] Slice Rev B on the Bambu P1S profile

## Goal

Record Bambu Studio settings and slicer previews for the four Rev B rail-fit parts, so another builder gets the same print. The parts and print notes are in the [Rev B rail-fit set](/hardware/ARCHIVE.md#rev-b-rail-fit-set). Rev B is kept for the ISS research quests; the supported classroom build is the [AMSAT CubeSatSim frame](/hardware/amsat-cubesatsim/README.md).

## Plan

1. Write down the printer (Bambu Lab P1S), nozzle size, build plate and Bambu Studio version.
2. Load `hardware/stl/rev-b-rail-corner-coupon.stl` (26 × 26 × 20 mm) rail end down. Slice with the stock PLA profile.
3. Load `rev-b-rail-frame.stl` (100 × 100 × 113.5 mm) upright as exported. Turn on build-plate supports, because the side walls start 5.4 mm above the bed. Check in the preview that supports reach under the recessed walls and that the four rail feet touch the plate.
4. Load `rev-b-base-plate.stl` and `rev-b-camera-plate.stl` (93.3 × 93.3 × 4.4 mm) flat face down, locator tabs up.
5. For each part, save a screenshot of the sliced preview and write down layer height, wall count, infill, supports, brim, print time and filament grams. Copy any slicer warning word for word.

### Check your work

You have a table with one row per part (four rows), every setting listed in step 5, one preview image per part, and any warnings. A second builder who loads the same files with your table gets the same print time within a few minutes.
