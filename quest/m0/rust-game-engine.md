# [XL] Move classroom games and MoQ logic to Rust

## Goal

Run the classroom game simulations in Rust with the Bevy ECS scheduler. Build each browser game with its current controls, lessons and classroom room behavior.

## Plan

1. Hold the Point. Port the reaction-wheel simulation and verify all five levels against the browser fallback. Keep the keyboard, touch, and screen-reader controls on the game page.
2. Keep the Lights On, Make the Link, and Read the Beacon. Port the power, packet and beacon rules separately. Play each corresponding lesson from its first step through the debrief.
3. Pick the Orbit, Recovery Clock, and Catch the Pass. Reuse the Rust orbital and receiver code where the lesson uses the same assumptions. Compare the desktop and browser results against the existing fixtures.
4. Balloon Watch and Field Count. Port the practice and scoring rules. Verify that learners can still complete a round offline and in a classroom room.
5. Rockoon Battle. Verify the existing browser game's turn state and score rules before porting them. Compare replays and reconnects between two browsers on the same room.
6. Mission labs and pedal trainer. Reuse the Rust radio and power models where their inputs and outputs match the exercises. Verify the three mission completions and the pedal trainer's bench and pass paths.
7. MoQ. Inventory the existing native Rust publishers and subscribers and the browser transport. Move shared message validation and room state to Rust and verify WebTransport, fallback, and reconnect behavior across versions.

### Progress

- Hold the Point and Keep the Lights On use Bevy ECS for their simulations and scoring. Their existing browser controls and classroom rooms still work through the same game pages.
- Both games have deterministic Rust parity tests and browser tests for desktop, touch, and JavaScript fallback. The lessons point to the relevant Rust model.
- Make the Link is the next simulation in the sequence.

### How to check

- [ ] Run deterministic Rust and browser parity checks for each migrated game.
- [ ] Complete the relevant lessons using keyboard and touch in the browser.
- [ ] Build the Worker site and GitHub Pages mirror and exercise the same game on both builds.
- [ ] Verify live two-browser play before replacing a room protocol.
