# Classroom game simulations

Hold the Point runs its reaction-wheel model and Keep the Lights On runs its battery, contact, and camera model in the Bevy ECS scheduler. Both use Rust scoring. The browser handles the SVG, sound, controls, and classroom room. It chooses the JavaScript fallback for a round if WebAssembly is unavailable or still loading when the player starts.

From the repository root, generate the checked-in browser asset after editing the Rust game. The build uses the pinned Rust toolchain and WebAssembly target in this crate.

```sh
bash scripts/classroom-games-wasm.sh --write
node --test site/tests/rust-games.test.mjs
```

The site bundles the asset with a hashed URL. Rebuild the GitHub Pages mirror with `npm run build:github` from `site/`.

Run `bash scripts/classroom-games-wasm.sh --check` to verify the committed asset before publishing. CI runs this check before building the site.
