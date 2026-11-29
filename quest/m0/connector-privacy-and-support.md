# [S] Describe the learning connector in Privacy and Terms, and add a support page

## Goal

The public Privacy and Terms pages explain, in plain language, what the optional read-only learning connector for real-time intelligence assistants receives, keeps and never does, and how to use it. A new `/support/` page says how to get help. Plugin stores ask for a privacy policy, terms and a support page, and learners 13 and up and their adults can read all three.

## Plan

1. Add a "Real-time intelligence and the learning connector" section to `site/src/pages/privacy.astro`: what it receives (tool name and words, used only to find a page, not stored; the network address seen briefly for rate limiting and not logged), what it keeps (one short log line: time, kind, tool name, result code, duration), what it never does (write, control hardware or a relay, take student details, open other addresses), the assistant's own policy, sharing and control, and the private mailbox for requests.
2. Add a "Using the learning connector" section to `site/src/pages/terms.astro` and a contact line that names the private mailbox (`privacyEmail` in `site/src/hubs.mjs`) and the support page.
3. Add `site/src/pages/support.astro` (issues for public bugs, the private mailbox for help and privacy requests, GitHub private reporting for security, no promised reply time). List `/support/` in `sitemap.xml.ts` and in `publish-github.mjs`.
4. Keep the operator as "a volunteer project by hi-kd" with no company or full name, and say "real-time intelligence". Add `site/tests/legal-pages.test.mjs`.
5. Run `npm test` and `npm run build` in `site/`, then `npm run build:github` so `docs/` matches. Confirm the connector description against the final `mcp/` code and Worker settings before merging. Do not add or modify `.github/workflows`.

### How to check

- [ ] `npm test` in `site/` passes, including `legal-pages.test.mjs`, and `npm run build` includes `/support/`.
- [ ] The privacy page says the connector does not record question text or a network address, and the log fields it lists match what `mcp/src/http.mjs` logs.
- [ ] No page names a company or a full name, and the copy says "real-time intelligence" (see `quest/m0/site-real-time-intelligence.md`).
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
