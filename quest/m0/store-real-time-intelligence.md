# [S] Say real-time intelligence in the store listing

## Goal

The store listing in `plugin/store/` says "real-time intelligence" where it used to say SI, following Kyle's wording decision of 28 Nov 2026. It never says AI or SI. Tool names, ids and file names stay the same.

## Plan

1. Edit the copy in `plugin/store/listing.json`, the one source for every form, then run `node plugin/store/scripts/build-forms.mjs` to rewrite `forms/`.
2. Update the wording note in `plugin/store/README.md` and the planned page section name in `REQUIREMENTS.md`.
3. Make `scripts/check-listing.mjs` fail if listing copy says AI, SI or Super Intelligence.

### Check your work

- [ ] `node plugin/store/scripts/check-listing.mjs` ends with "all checks passed", and the Grok brief description stays under 600 characters.
- [ ] `grep -rnwE 'AI|SI' plugin/store/listing.json plugin/store/forms` finds nothing.
- [ ] Nothing is submitted to a store, and nothing merges without Kyle's OK.
