# [S] Keep cubesatclass.org indexable with org canonicals and 301 redirects

## Goal

Search engines may index `cubesatclass.org`. Every public page's canonical points at its `https://cubesatclass.org/...` URL, `robots.txt` allows crawling and names the org sitemap, and `cubesat.club`, `www.cubesat.club`, `cubesatclass.com`, `www.cubesatclass.com` and `www.cubesatclass.org` each send a path-preserving 301 to the same path on `cubesatclass.org`. The `cubesatclass.io` and `cubesatclass.dev` hub homes keep their own canonicals.

## Plan

1. On `site/src/pages/hub/[slug].astro`, set `canonical` to `https://cubesatclass.org/hub/<slug>/` instead of the hub host (`cubesat.app`, `cubesatclass.io`, `cubesatclass.dev`). Leave the header links pointing at those hub homes.
2. In `site/src/worker.mjs`, when a hub host serves `/`, rewrite that page's canonical and `og:url` back to `https://<hub-host>/`, so those hubs are unchanged. Add Worker tests for the org URL and both hub homes.
3. `redirected()` already returns 301 for `cubesatclass.com`. Live apex `https://cubesatclass.com` is intercepted by a zone Redirect Rule before the Worker: zone `cubesatclass.com`, ruleset "Classroom redirect" (`4c19bfe71551404689bfffb27099c134`), rule `079a22524b394a658e040a69e0079aa1` (`ref`: `cubesat_com_to_org`), `status_code` 308, path and query already preserved. After this quest's approved deploy, change only `status_code` to 301. Do not change the expression or the target.
4. Do not add `noindex` to public pages. Leave the 404 template's `robots="noindex"` in place (it is not in the sitemap). Do not change `cubesatclass.io` or `cubesatclass.dev` except for the Worker rewrite in step 2. Do not add or modify `.github/workflows`.
5. The rockoon workbook at `site/public/rockoon/workbook/index.html` is a public page (linked from the nav and lessons) but was missing a canonical and a sitemap entry. Add `<link rel="canonical" href="https://cubesatclass.org/rockoon/workbook/">` and list `/rockoon/workbook/` in `site/src/pages/sitemap.xml.ts`.
6. Run `npm test` and `npm run build` in `site/`, then `npm run build:github` so `docs/` matches the new hub canonicals and the workbook sitemap entry.

### How to check

- [ ] Every sitemap URL on a built or live `cubesatclass.org` page has `<link rel="canonical">` pointing at that same org URL, and no public page sends `noindex` as a header or a meta tag (the 404 template may keep `noindex`).
- [ ] `https://cubesatclass.io/` and `https://cubesatclass.dev/` still have canonicals to themselves. Other paths on those hosts still canonical to `cubesatclass.org`.
- [ ] `https://cubesatclass.com/games/?utm=seo-audit&ref=1` returns 301 to `https://cubesatclass.org/games/?utm=seo-audit&ref=1`. The other redirect hosts stay on 301 with the path and query kept.
- [ ] `npm test` in `site/` passes, `docs/` matches `npm run build:github`, and `quest --root . check` exits 0.
- [ ] No live deploy or Redirect Rule change ran without Kyle's explicit approval.
