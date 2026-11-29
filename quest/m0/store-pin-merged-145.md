# [S] Store: pin the Grok catalog to the exact #145 merge commit

## Goal

On submit day, the Grok catalog entry, the xai-org/plugin-marketplace PR and every form use the plugin folder (`mcp/plugin/cubesat-class`) at exactly the commit that merged #145 into main. A script checks it before anything is pasted. Nobody pins "HEAD at submit time" again.

## Plan

1. Add `plugin/store/scripts/check-pin.mjs`. With no argument, it prints the #145 merge commit from the GitHub API. Given a SHA, it fails unless that SHA is a full 40-character lowercase SHA, equals #145's merge commit, is on main, and holds a `plugin.json` and `.mcp.json` that match `listing.json` (id, server key, type http, no headers, same URL).
2. `grok/dry-run.sh <sha>` runs the check first. Update the catalog entry placeholder, the generated `forms/grok-marketplace-pr.md` (through `build-forms.mjs`) and the README checklist. Keep the diff narrow: the store wording change is on another branch (#155).
3. Add regression tests in `plugin/store/scripts/check-pin.test.mjs`: a later main commit, an unmerged PR, short or branch pins, a commit not on main, and plugin-folder mismatches all fail, and no form says `ls-remote`.

### How to check

- [ ] `node --test plugin/store/scripts/check-pin.test.mjs` passes (7 tests).
- [ ] `node plugin/store/scripts/check-pin.mjs` prints the #145 merge commit (404a2073d0a4dd8914a04a5be29b53cee7e51dad), and `node plugin/store/scripts/check-pin.mjs <that sha>` prints ok. Any other SHA fails.
- [ ] `bash plugin/store/grok/dry-run.sh <that sha>` ends with "DRY RUN OK", and `node plugin/store/scripts/check-listing.mjs` passes.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
