# [S] Pick the Orbit fits a phone, with nothing over the globe

## Goal

On a phone in portrait, Pick the Orbit is one clean screen: the globe, a guidance line, the altitude and inclination steppers, Launch, the five orbit numbers, the targets and the mode buttons all fit under the site header with no page scroll and nothing scrolling inside the card. Nothing covers the globe after load. No text is cut off with an ellipsis. Text in the game is at least 12px and the orbit readout drawn on the globe is at least 14px. Every tap target is at least 44px. A disabled control always shows why.

Reported from a Galaxy A16 in Chrome: a large mission card with the patch art covered the globe, the readout on the globe was tiny and hidden behind it, the subtitle ended in "…", the mission bar and buttons fell below the fold, Launch looked disabled with no reason, and "Window —" and "Not yet" were not explained.

## Plan

1. Open straight into the first mission. The brief shows in the guidance line until the orbit first moves, then the line gives live advice. No card covers the globe on load; How to play stays behind `?`.
2. Show the mission result (stars, score, Next mission, Same mission) in the control panel, not over the globe. Launch hides once flown, and the guidance line says what to do next. Launch has `aria-describedby` on the guidance line.
3. On screens up to 840px wide, stack the controls under a globe that takes whatever height is left (`100dvh` minus the header). A mission picker replaces the scrolling chips; the duplicate Start button steps aside for the restart icon. Altitude and inclination share one row. The mission bar steps aside for the target list, which already says how many passes each target needs.
4. Spell out the numbers: Window reads "No limit", "Open", "N s left" or "Closed", and the target count reads "0 of 1 hit" or "All on target".
5. Draw the globe's labels, readout and handles in CSS pixels times the device pixel ratio. The inclination handle is 22px across and answers a touch within 24px. On a narrow globe the readout steps aside because the same numbers sit under it.
6. Never clamp a game subtitle with an ellipsis (`GameHeading`). On a short phone screen the subtitle moves out of sight but stays readable to screen readers. Narrow crumbs drop the extra "All games" pill so the game name is never cut off.

### How to check

- [ ] `npm run build && node --test tests/mobile-pick-the-orbit.test.mjs` in `site/` passes. It loads the built page at 384×692 (Galaxy A16) and 426×804 (Pixel 9 Pro), the Chrome viewports measured on the phones, 375×667, 412×915 and 768×1024 and checks: no sideways scroll, nothing over the globe, no ellipsis or line clamp, no inner scrolling, no tap target under 44px, no text under 12px, every disabled control has a reason, the game ends above the bottom of the screen, the globe is at least 110px tall, layout shift under 0.1, and Launch works from the first screen.
- [ ] The same test fails on the code before this change.
- [ ] On a real Android phone in Chrome (Galaxy A16 or Pixel 9 Pro over adb and Chrome remote debugging), the page loads with the globe uncovered and the whole game on one screen.
- [ ] Desktop at 1280×800 still shows the globe beside the controls, with the mission chips.
- [ ] Launching shows the result in the panel, not over the globe; Next mission and Same mission work.
- [ ] `npm test` in `site/` passes.

- [ ] At 320 CSS pixels, both adjustment rows fit without sideways scrolling.
