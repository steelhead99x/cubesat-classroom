# CubeSat Classroom case badge

The [standalone badge](cubesat-classroom-badge.stl) uses the same mark and lettering as the case. Its flat back can sit on a compatible CubeSat or FlatSat case. Slice it with the printer profile for your material.

Regenerate the badge from the repository root.

```sh
cargo run --release -p amsat-kit --bin classroom-badge -- hardware/amsat-cubesatsim/branding/cubesat-classroom-badge.stl
```
