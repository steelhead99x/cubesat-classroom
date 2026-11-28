# [S] Say real-time intelligence in the docs, game lessons and printed quick start

## Goal

The last places that said AI or SI now say "real-time intelligence", following Kyle's rule for all of CubeSat Class (28 Nov 2026). They are the assistant plans, the fork guide, the skills page, the printed quick-start sheet, the five game lessons and one M1 firmware check. The phrase is used naturally: where a sentence is already clear, it says "assistant" instead.

## Plan

1. Edit `docs/assistant-plans.md`, `docs/fork-guide.md` and `docs/skills.md`. The hosted guide "says it is a real-time intelligence agent", which matches `AGENTS.md`.
2. In `crates/printouts/src/quick_start.rs`, the sheet's heading becomes "With a real-time intelligence assistant." Regenerate `output/pdf/cubesat-classroom-quick-start.pdf` with `cargo run --locked -p printouts --bin quick-start-pdf`.
3. In the five game lessons (keep-the-lights-on, read-the-beacon, pick-the-orbit, make-the-link, hold-the-point), the arithmetic note says "a real-time intelligence assistant". Rebuild `docs/` with `npm run build:github`.
4. Leave `mcp/`, ids, file names, tool names and earlier quest records alone.

### Check your work

- [ ] `git grep -nwE 'AI|SI' docs/assistant-plans.md docs/fork-guide.md docs/skills.md crates/printouts site/src/content/quests` finds nothing.
- [ ] `cargo test -p printouts` and clippy pass, and the regenerated PDF is still one page.
- [ ] `npm test`, `npm run build`, `npm run build:github` and `quest --root . check` pass.
- [ ] Nothing merges without Kyle's OK.
