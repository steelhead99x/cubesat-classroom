# [S] Keep game and crew token routing when #125 meets main

## Goal

#125 edited the `GAMES` line in `site/src/games-token.mjs`, and main had grown crew codes for the class games on that same line. The merge keeps both kinds of routing. Rockoon room names need a five-letter room code and get a seat ticket for that room only. Every class game has its shared `live` room, and a crew code gives a crew its own room. #125's v6 comment is kept.

## Plan

1. Merge `origin/main` into `codex/csc-upstream-review-fixes`. Take main's `GAMES` table (all nine class games and every Rockoon name) and #125's comment line.
2. Add two regression tests to `site/tests/games-token.test.mjs`: game routing, where each Rockoon name needs a room code, ignores a crew code and issues a ticket; and crew routing, where each class game gets `live` without a crew, its crew room with one, no ticket, and a 400 for a bad crew code.

### How to check

- [ ] `node --test site/tests/games-token.test.mjs` passes, including both new routing tests.
- [ ] `git diff origin/main -- site/src/games-token.mjs` shows only the comment line.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
