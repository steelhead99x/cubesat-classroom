# [S] Make the README simple and clear for every age

## Goal

The top-level `README.md` and the top of `quest/README.md` read clearly for a 13-year-old, a teacher and a parent. Each opens with one line on what the project is, then three "Start here" steps (students, teachers, parents and volunteers), then the two ways to learn: click through on the site, or with a real-time intelligence tutor through the CubeSat Class MCP. Space words are explained the first time they appear. Setup and developer details move to `docs/developers.md`.

## Plan

1. Rewrite `README.md`: a one-line summary, what a CubeSat is, Start here, Two ways to learn, What you can do, three plain definitions (ground station, pass, telemetry), Radio and safety, Help build it, Credits and License. Keep the `#radio-and-safety` and `#credits` anchors that other pages link to.
2. Move the status details, the telemetry diagram, the works-today table, account rules, installer, CI commands, labs table, Rust tools and the full radio rules into a new `docs/developers.md`, and link it from `CONTRIBUTING.md`.
3. Rewrite the top of `quest/README.md` the same way. Keep every quest index section and the anchors other files link to: `#start-with-what-you-have`, `#mentor-quests`, `#m0--start-now` and `#flight-heritage-and-the-suborbital-research-flight`.
4. Say "real-time intelligence", never AI or SI, and don't overuse it. Rename the quick-start heading to "With a real-time intelligence tool" and update its link. In `AGENTS.md`, the agent says it is a real-time intelligence agent if asked.
5. Link the MCP setup steps at `mcp/README.md#install` from the MCP pull request. Do not edit `mcp/`.

### How to check
- [ ] `quest --root . check` exits 0.
- [ ] Every relative link in `README.md`, `docs/developers.md` and `quest/README.md` resolves, except `mcp/README.md#install` until the MCP pull request lands.
- [ ] `grep -nwE 'AI|SI' README.md quest/README.md docs/developers.md docs/quick-start.md AGENTS.md CONTRIBUTING.md` finds nothing.
- [ ] Not merged without Kyle's OK.
