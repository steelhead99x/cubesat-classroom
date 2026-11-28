# [S] Make the browser lessons specific and correct

## Goal

The 11 browser lessons on `/quests/` that no game rework touches read as plain, specific steps for ages 13 and up. Each step names the real button, number or file. Each "Check your work" line is a done check with a value a learner can compare against. Every number matches the station code or a cited source.

## Plan

1. Rewrite `first-contact`, `bring-back-a-picture`, `lose-the-signal`, `fresh-or-historical`, `light-and-shadow`, `catch-the-pass`, `rockoon-battle`, `follow-the-doppler`, `predict-a-pass`, `who-may-transmit` and `predict-a-rocket` in `site/src/content/quests/`. Cut repeated boilerplate, such as the level-unlock paragraph in every game lesson and the "which conclusions would change" outro. Explain each space term the first time it appears.
2. Check every number against the code: `Sample::synthetic`, `MAX_AGE` and `MAX_CLOCK_SKEW` in `src/main.rs`; `REQUEST_LIFETIME_MS` and the 16-id replay window in `src/classroom.rs`; the 8 frames 500 ms apart in `StationDemo.astro`; `SF` in the Catch the Pass rules; `balloonPosition` in the Rockoon Battle rules; `PASSBAND_HZ` in `site/src/lib/pass.mjs`.
3. Leave `keep-the-lights-on`, `make-the-link`, `hold-the-point`, `read-the-beacon` and `pick-the-orbit` alone. The game rework pull requests rewrite those lessons with their games.
4. Refresh the five station lessons in `mobile/src/data/quests.json`, so the app teaches the same steps. The app carries only lessons with no browser-only `tool`. `mobile/scripts/sync-quests.mjs` follows the same rule, and `site/tests/mobile-quests.test.mjs` fails if the app copy drifts from the lesson files.
5. Fix the Bring back a picture hint in `site/src/guide/answers.mjs`: 8 frames have 7 gaps, so the burst takes about 3.5 s.

### How to check
- [ ] `npm test` and `npm run build` pass in `site/`, and `npm run build:github` refreshes `docs/`.
- [ ] `quest --root . check` exits 0.
- [ ] Each of the 11 lessons renders at 360px and 1280px with no layout shift above 0.1.
- [ ] No lesson step links to a private repository.
- [ ] Not merged or deployed without Kyle's OK.
