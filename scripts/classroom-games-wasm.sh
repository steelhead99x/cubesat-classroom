#!/usr/bin/env bash
set -euo pipefail

mode=${1:-}
case "$mode" in
  --check|--write) ;;
  *) echo "Usage: bash scripts/classroom-games-wasm.sh --check|--write" >&2; exit 2 ;;
esac

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
target="$root/target/classroom-games"
asset="$root/site/src/games/classroom_games.wasm"
cargo_home=${CARGO_HOME:-"$HOME/.cargo"}

# Rust embeds source locations in panic messages. Normalize checkout and registry paths.
flags="--remap-path-prefix=$root=/workspace"$'\x1f'"--remap-path-prefix=$cargo_home=/cargo"
cd "$root/crates/classroom-games"
args=(--locked --profile wasm-release --target wasm32-unknown-unknown --target-dir "$target")
env -u RUSTUP_TOOLCHAIN CARGO_ENCODED_RUSTFLAGS="$flags" cargo clippy "${args[@]}" -- -D warnings
env -u RUSTUP_TOOLCHAIN CARGO_ENCODED_RUSTFLAGS="$flags" cargo build "${args[@]}"
built="$target/wasm32-unknown-unknown/wasm-release/classroom_games.wasm"

if [[ $mode == --write ]]; then
  install -m 644 "$built" "$asset"
elif ! cmp -s "$built" "$asset"; then
  echo "Game WebAssembly is stale. Run 'bash scripts/classroom-games-wasm.sh --write' and rebuild GitHub Pages." >&2
  exit 1
fi
