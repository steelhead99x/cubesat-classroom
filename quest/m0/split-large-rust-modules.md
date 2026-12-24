# [M] Split oversized Rust modules for readability

## Goal

The largest single-file Rust modules (`src/mission/engine.rs` at 2,619 lines, `src/receiver.rs` at 1,481 lines, `src/live.rs` at 1,275 lines, and `src/bridge.rs` at 1,167 lines) are split along clear functional boundaries so reviews and edits stay focused.

## Plan

Review finding: **L (4/10)**. Several production modules exceed 1,000 lines, increasing reader load and merge-conflict risk.

1. Start with `src/mission/engine.rs` (2,619 lines): separate state/types, command handling, and simulation/tick logic into focused submodules under `src/mission/`.
2. Repeat only where a clean seam exists for `src/receiver.rs` (1,481 lines) and `src/live.rs` (1,275 lines).
3. Keep all public APIs unchanged and avoid adding unnecessary wrappers.
4. Run `cargo fmt --check`, `cargo clippy --locked --workspace --all-targets -- -D warnings`, and `cargo test --locked --workspace`.

- [ ] Each split preserves existing behavior with `cargo test --locked --workspace` green.
- [ ] `cargo clippy --locked --workspace --all-targets -- -D warnings` passes.
