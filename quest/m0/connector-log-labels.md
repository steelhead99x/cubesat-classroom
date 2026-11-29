# [S] Privacy: say exactly what the connector logs (fixed labels only)

## Goal

The Privacy and Terms pages describe the learning connector's request log exactly as `mcp/src/http.mjs` in #145 writes it (head 7aade18): one line per request made only of fixed labels (`evt`, `path`, `method`, `rpc`, `tool`, `status`, `ms`, and `reason` or `err` on failure), never caller-supplied text. The page can no longer promise more or less than the code.

## Plan

1. Add `site/src/connector-log.mjs` with the logged fields in plain words and the Workers Logs retention cap (7 days), and render the privacy list from it.
2. Rewrite "What it keeps" in `site/src/pages/privacy.astro`: fixed labels only; no network address, browser or app name, browser site, headers, web address or query, question text, tool words or ids, or body; unknown request types and tool names become "unknown"; Cloudflare's automatic Workers request logs are off; Cloudflare keeps its own network logs under its platform terms. Say the rate limit is 300 requests a minute per address, held briefly in memory.
3. Add one sentence to the connector section of `site/src/pages/terms.astro`.
4. Keep "a volunteer project by hi-kd" and hello@cubesat.club, and say "real-time intelligence", never SI or AI.
5. Regression tests in `site/tests/legal-pages.test.mjs`: the page renders from the shared list; once `mcp/` is on main, the list equals `LOG_FIELDS` in `mcp/src/http.mjs`.
6. Run `npm test`, `npm run build` and `npm run build:github` in `site/`.

### How to check

- [ ] `npm test` in `site/` passes, including the three new legal-page tests (the `mcp/` comparison skips until #145 merges, then runs).
- [ ] With #145's `mcp/src/http.mjs` (7aade18) copied in, the field comparison passes; with the old f342bba file it fails.
- [ ] `/privacy/` lists nine fixed labels and says nothing a caller types is logged; no page uses "SI" or "AI".
- [ ] `docs/` matches `npm run build:github`, `quest --root . check` exits 0, and the pull request was not merged automatically.
