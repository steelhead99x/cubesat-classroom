# Classroom game simulations

Hold the Point runs its reaction-wheel model and scoring in the Bevy ECS scheduler. The browser handles the SVG, sound, controls, and classroom room. It chooses the JavaScript fallback for a round if WebAssembly is unavailable or still loading when the player starts.

From the repository root, generate the checked-in browser asset after editing the Rust game. Use the installed `wasm32-unknown-unknown` Rust target.

```sh
cargo build --locked --release -p classroom-games --target wasm32-unknown-unknown --target-dir target
cp target/wasm32-unknown-unknown/release/classroom_games.wasm site/src/games/hold-the-point/
node --test site/tests/pointing-engine.test.mjs
```

The site bundles the asset with a hashed URL. Rebuild the GitHub Pages mirror with `npm run build:github` from `site/`.
