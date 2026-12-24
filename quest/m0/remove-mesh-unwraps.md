# [XS] Replace unwrap calls in crates/cubesat-cad/src/mesh.rs

## Goal

`crates/cubesat-cad/src/mesh.rs` handles integer conversions without panicking via `.unwrap()` on `u32`/`usize` conversions.

## Plan

Review finding: **M (5/10)**. `crates/cubesat-cad/src/mesh.rs` is the only production Rust file in `src/` and `crates/` with `.unwrap()` calls (lines 28-30 and 148).

1. Replace `usize::try_from(t[i]).unwrap()` at lines 28-30 with checked conversion or error propagation.
2. Replace `u32::try_from(self.triangles.len()).unwrap()` at line 148 with an explicit error (e.g. `MeshError::TooManyTriangles` or `io::Error::new(InvalidData, ...)`).
3. Add a unit test verifying oversized triangle counts return an error instead of panicking.
4. Run `cargo test --locked -p cubesat-cad` and `cargo clippy --locked -p cubesat-cad --all-targets -- -D warnings`.

- [ ] `crates/cubesat-cad/src/mesh.rs` contains zero `.unwrap()` calls outside `#[cfg(test)]`.
- [ ] `cargo test --locked -p cubesat-cad` passes.
- [ ] `cargo clippy --locked -p cubesat-cad --all-targets -- -D warnings` passes.
