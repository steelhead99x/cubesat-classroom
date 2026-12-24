# [S] Migrate CI and docs from quest CLI to bpq

## Goal

`scripts/ci.sh`, `quest/README.md`, and `docs/quick-start.md` use `bpq` (Bitprairie Quest) instead of the legacy `quest` CLI so CI and contributor instructions match the installed tooling.

## Plan

Review finding: **M (6/10)**. `scripts/ci.sh:133-135` still requires `quest` and runs `quest --root . check`, and `quest/README.md:65` and `docs/quick-start.md:43` still tell contributors to run `quest check` / `quest unblocked`.

1. Update `scripts/ci.sh` lines 133-135 to check for `bpq` and run `bpq --root . check`.
2. Update `quest/README.md:65` and `docs/quick-start.md:43` to reference `bpq check` and `bpq unblocked`.
3. Update the error message in `scripts/ci.sh` so it no longer references `QUEST_BIN` or `quest 0.23.1`.
4. Run `bpq check` and `shellcheck scripts/ci.sh`.

- [ ] `grep -rn "quest check\|quest unblocked" scripts/ci.sh quest/README.md docs/quick-start.md` returns no matches.
- [ ] `shellcheck scripts/ci.sh` passes.
- [ ] `bpq check` passes from the repository root.
