# [S] Every content page is clean on a phone

## Goal

On a phone, every page outside the games is easy to read and tap: nothing scrolls sideways, every link or button that stands on its own is at least 44px, text is at least 12px, nothing is cut off, a disabled control always says why, and the page uses the whole screen of a notched phone (`viewport-fit=cover`) while keeping text and buttons clear of the notch, rounded corners and home bar.

Found on a Galaxy A16 and a Pixel 9 Pro in Chrome: the footer Privacy and Terms links were 36px wide, the footer headings were 11.5px, the Menu button dropped its word on the A16, the page did not use `viewport-fit=cover`, glossary links were 16–20px tall, the receiver board hotspots on the home page were 26px, the lesson Back button was disabled with no reason, and the rockoon workbook fields were 35–37px tall.

## Plan

1. Add `viewport-fit=cover` to the site layout and the rockoon workbook. Keep `.shell` content, the header and the footer inside `env(safe-area-inset-*)`.
2. Footer: headings at 14px, the bottom row at 14px, and Privacy, Terms and the column links at least 44×44px.
3. Header: on phones under 25rem a smaller logo and tighter buttons keep the word "Menu" beside its icon. Only screens under 22rem drop the word, which stays for screen readers.
4. A shared `.tap` class gives stand-alone links a 44px tap area. The glossary uses it for its breadcrumb, sources, related terms and edit links.
5. Raise small labels to at least 12px: `.t-src`, figure captions, terminal copy buttons, the station demo readout labels and the receiver pedal labels.
6. The receiver board hotspots keep their 1.6rem dot inside a 44px tap area. The lesson Back button points at "Step 1 of N" with `aria-describedby`. The rockoon workbook fields, check boxes and toggles are 44px.
7. The phone fit check also measures a closed `<select>`, so a picker whose chosen option does not fit counts as cut-off text.
8. Pick the Orbit: on phones under 30rem the mission picker gets its own full-width row, so "1. Over Svalbard" and "4. Power and coverage" show in full (the A16 showed "1. Over Svalbar").

### How to check

- [ ] `npm run build && node --test tests/mobile-site.test.mjs` in `site/` passes. It loads 18 kinds of page at 384×692 (Galaxy A16), 426×804 (Pixel 9 Pro) and 375×667 and fails on sideways scroll, a missing `viewport-fit=cover`, a stand-alone tap under 44px, text under 12px, cut-off text (including a closed select) or a disabled control with no reason.
- [ ] The same test fails on the code before this change.
- [ ] On a real Galaxy A16 and Pixel 9 Pro in Chrome (adb and Chrome remote debugging), the home, games, lessons, glossary and plans pages show the word Menu in the header and have no sideways scroll.
- [ ] Desktop at 1280×800 looks the same as before apart from the larger footer headings.
- [ ] `npm test` in `site/` passes.
