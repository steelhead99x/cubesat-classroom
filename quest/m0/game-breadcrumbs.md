# [S] Fix game-page breadcrumbs so the current name is visible

## Goal

On every game page, the breadcrumb reads `Home › Games › <current game>` with even spacing at 360px and 1280px. The current name is visible (ink on paper, not white) and marked with `aria-current="page"`.

## Plan

1. Stop `@layer base` in `site/src/theme.css` from painting every `nav` link and `aria-current="page"` as if it sat on the navy site header.
2. Put shared breadcrumb styles on `.game-page nav.crumbs` in `site/src/games/game-layout.css`: ink current name, accent links, column-gap, and 44px tap targets.
3. Give field game pages (`recovery-clock`, `balloon-watch`, `swarm-count`) the same crumbs and the `game-page` class.
4. Add `site/tests/game-crumbs.test.mjs` and rebuild the GitHub Pages `docs/` copy.

### How to check

- [ ] Live computed style for the current crumb is ink (`#14183a`), not white, on Read the Beacon and the other game pages.
- [ ] Separators have visible spacing; “← All games” still sits at the end of the row.
- [ ] Field game pages use `aria-current="page"` with the game name.
- [ ] `node --test tests/game-crumbs.test.mjs` and the site test suite pass.
- [ ] `npm run build:github` in `site/` succeeds with `docs/` up to date.
