# [S] Prepare the CubeSat Classroom plugin store listing

## Goal

The repository holds a complete, checked listing package for the CubeSat Classroom connector, plugin and skill at `plugin/store/`: the real submission requirements for Grok, Cursor, Claude and OpenAI with their sources, paste-ready form values, an icon and screenshots, and test cases. Nothing is submitted or deployed. The package says what the owner must do, what is blocked, and a realistic timeline.

## Plan

1. Write `plugin/store/REQUIREMENTS.md` from official pages only: the xAI submit-a-plugin form, the `xai-org/plugin-marketplace` contributing guide, the Grok connector docs, Cursor's plugin docs and publisher terms, Claude's directory docs and policy, and OpenAI's plugin docs. Say plainly what is not published.
2. Put every listing field in `plugin/store/listing.json` in plain copy for ages 13 and up, with "real-time intelligence" wording, hello@cubesat.club as the support contact, and the operator as "a volunteer project by hi-kd". Generate the per-store forms in `plugin/store/forms/` with `scripts/build-forms.mjs`.
3. Add the icon (SVG and square PNGs from 48 to 1024 px, in the site's navy plate style) and five 1600 by 1000 screenshots made from real tool output.
4. Add Grok drafts in `plugin/store/grok/` (`plugin.json`, `.mcp.json`, catalog entry, own-marketplace file) and `dry-run.sh`, which runs xAI's `validate-catalog.py` and `generate-plugin-index.py --check` against a throwaway clone.
5. Add `plugin/store/TESTING.md` (five positive and three negative cases), `INSTALL-NOW.md` (no-review paths) and a README with the done, needs-the owner and blocked checklist and a timeline.
6. Add `scripts/check-listing.mjs`, which fails on any limit, icon size, screenshot size, placeholder, emoji, wording other than "real-time intelligence" for these tools, or a company or full name.
7. Do not edit `mcp/`, do not add or modify `.github/workflows`, and do not submit to any store.

### How to check

- [ ] `node plugin/store/scripts/check-listing.mjs` prints "all checks passed".
- [ ] `bash plugin/store/grok/dry-run.sh` ends with "DRY RUN OK".
- [ ] Every requirement in `REQUIREMENTS.md` has a source URL, and anything not published is marked as such.
- [ ] No file in `plugin/store/` names a company or a full name, and the support contact is hello@cubesat.club.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
