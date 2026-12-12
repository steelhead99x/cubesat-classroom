# CubeSat Classroom website

The public site connects learners 13 and up, their teachers and guardians, and volunteer mentors to the ground station, balloon lesson, 3D-print files, and contribution quests. The Astro pages and Tailwind styles live in `src/`. The banner uses the project's Rev B CAD preview.

The classroom mark and favicon in `public/` and the README wordmarks in `../docs/assets/` come from the CubeSat Classroom v1.1 brand kit. The web theme uses its navy and Orbit Blue alongside the lesson and simulator status colors. [Mission briefing](https://hikd.ai/tis/) · [Brand kit (review access)](https://hikd.ai/tis/brand/)

## Preview locally

Use Node.js 24.

```sh
cd site
npm ci
npm run dev
```

## Phone checks

The phone tests load the built site in Chrome at real phone sizes and fail on sideways
scroll, anything covering a game, cut-off text, inner scrolling, small taps or text, and
disabled controls with no reason. They skip when `dist/` or Chrome is missing.

```sh
npm run build
node --test tests/mobile-pick-the-orbit.test.mjs tests/mobile-site.test.mjs
```

Chrome is found at the usual install paths. Set `CHROME=/path/to/chrome` if yours is
somewhere else. It is a local test setting only, not a Worker variable.

## Publish

For GitHub Pages, run `npm run build:github` from `site/` and commit the generated files in `docs/` along with the source changes. GitHub Pages serves `docs/` on `main` at `https://steelhead99x.github.io/cubesat-classroom/`, a mirror of the public site; the build uses that path for every link, and canonical URLs point to `cubesatclass.org`. If you give the mirror a domain of its own with `docs/CNAME`, the build switches to the domain root.

**Deploying today:** GitHub Actions is turned off for this repository (CI runs on PrairieDog with `scripts/ci.sh`; see `.prairiedog.toml`), so the Worker is deployed by hand from `site/`: `bash ../scripts/classroom-games-wasm.sh --check && npm ci && npm run build && npx wrangler deploy`. Run `npm run build` right before deploying; `npm run build:github` writes to `dist-github/` and never touches `dist/`.

Rockoon Battle's **Make a room** and room codes use server-run rooms (`/games/rockoon-wars/?mode=worker`). The `ROCKOON_ROOMS` binding stores room state in a SQLite Durable Object, which keeps one ordered history for each room. The `ROCKOON_REQUEST_LIMIT` binding limits room commands using namespace 4418 and IPv6 /64 keys. Wrangler creates the storage class with the `rockoon-room-v1` migration. **Make a private room** and private invites use the regular game's end-to-end encrypted MoQ rooms. The public lobby is also a MoQ room in the regular game, without a key.

For local checks, build the site and run `npx wrangler dev --local --persist-to .wrangler/rockoon-local`. Join the same server-run room from two browser profiles. Restart the local Worker with the same persistence path to check that the seats and match history return.


If Actions is turned back on, `.github/workflows/deploy-worker.yml` deploys the Worker after CI passes on `main`, once the repository secrets `CLOUDFLARE_API_TOKEN` (an API token from the "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID` are set. If the live quest guide is on, also set the repository variable `GUIDE_LIMITS_KV_ID` to the KV namespace id: `wrangler deploy` replaces bindings with the ones in its config, so a binding made only in the dashboard would be removed. You can also start it by hand from the Actions tab. To deploy from your own computer, run the WebAssembly check above and then run `npm run build` from `site/`. Deploy `dist/` as [Worker Static Assets](https://developers.cloudflare.com/workers/static-assets/direct-upload/) on the `cubesat-classroom` Worker. Include `src/worker.mjs` as the Worker entry point and `src/hubs.mjs` as a module. Set the static assets binding to `ASSETS` and run the Worker first for every path (`run_worker_first` in `wrangler.jsonc`).

| Custom domain | Role |
| --- | --- |
| `cubesatclass.org` | Classroom home, curriculum, and teacher pilot |
| `www.cubesatclass.org` | Permanent redirect to the same path on `cubesatclass.org` |
| `cubesatclass.com` | Redirect to `cubesatclass.org` |
| `www.cubesatclass.com` | Permanent redirect to the same path on `cubesatclass.org` |
| `cubesat.app` | iOS and Android template |
| `www.cubesat.app` | Permanent redirect to the same path on `cubesat.app` |
| `cubesatclass.io` | Ground station and radio |
| `www.cubesatclass.io` | Permanent redirect to the same path on `cubesatclass.io` |
| `cubesatclass.dev` | Software development and MoQ.pro testing |
| `www.cubesatclass.dev` | Permanent redirect to the same path on `cubesatclass.dev` |
| `cubesat.club` | Permanent redirect to the same path on `cubesatclass.org` (set in `redirects` in `src/hubs.mjs`) |
| `www.cubesat.club` | Permanent redirect to the same path on `cubesatclass.org` |

## Quest guide

The quest guide on the home and quest pages works without any setup: it shows the prewritten answers in `src/guide/answers.mjs`. Visitors choose from fixed questions, and there is no typing box.

To switch on the live guide (Claude Sonnet 5.5 through the Anthropic API) on Cloudflare:

1. Create an API key in the [Claude Console](https://platform.claude.com/). Do not use a personal Claude subscription.
2. Store it as a Worker secret: `npx wrangler secret put ANTHROPIC_API_KEY`. Never put it in the site code or a `PUBLIC_` variable.
3. Required for live answers: bind a KV namespace as `GUIDE_LIMITS` and set the secret `GUIDE_SALT` to a long random value. Without both, the guide only shows prewritten answers. They turn on daily limits per device, per network address and for the whole site, and cache answers for a day. Devices and network addresses are stored only as salted hashes that change every day and expire after 25 hours.
4. Run the Worker first for `/api/*` as well as `/`.
5. Rebuild the site with `PUBLIC_GUIDE_ENDPOINT=/api/guide npm run build` and deploy.

Optional settings: `GUIDE_MODEL` (default `claude-sonnet-5-5`), `GUIDE_EFFORT` (default `low`), `GUIDE_DAILY_LIMIT` (default 10 per device), `GUIDE_NETWORK_LIMIT` (default 150 a day per network address, so a changed device id cannot get around the device limit), `GUIDE_GLOBAL_LIMIT` (default 1000 a day for the site), `GUIDE_ALLOWED_ORIGINS` (comma-separated; by default only the site's own origin may call the guide). If the API fails, or the network or site-wide limit is reached, visitors get the prewritten answer. A device that reaches its own daily limit is asked to come back tomorrow. Workers KV has no atomic counter, so requests that arrive at the same moment can each slip past a limit; the defaults are kept low to bound that overshoot, and a Durable Object would be needed to close it. The guide's rules mirror [AGENTS.md](../AGENTS.md); review them with a teacher before switching it on for students.

The [Worker Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) share one build. The guided installer is served by the Worker at the `installer` address in `src/hubs.mjs` (`https://cubesatclass.org/start.sh`); the old `https://cubesat.club/start.sh` address redirects there, and GitHub Pages mirrors it at `https://steelhead99x.github.io/cubesat-classroom/start.sh`. The Rust station and its MoQ/QUIC relays run locally during the lesson.

## Private preview (password)

The Worker can keep every domain behind one password until the site is ready. Visitors see an "under construction" page with the mission statement and a password box. The password is a Worker secret. Never write it in this public repository.

1. Set the secret: `npx wrangler secret put SITE_PASSWORD`, then type the password when asked.
2. Run the Worker first for **every** path, not only `/`. `wrangler.jsonc` in this folder sets `run_worker_first` for you; if you deploy another way, set it yourself. Otherwise pages other than the home page are served without the check. After deploying, open a page such as `/quests/` in a private window and confirm it shows the under-construction page.
3. Required: `npx wrangler secret put PREVIEW_COOKIE_SECRET` with a long random value, so the sign-in cookie cannot be used to guess the password. Without it the password form does not sign anyone in. When the guide's `GUIDE_LIMITS` store and `GUIDE_SALT` are set, wrong passwords are limited to `PREVIEW_UNLOCK_LIMIT` (default 20) per network address a day; otherwise add a Cloudflare rate-limiting rule on `POST /preview-unlock`.
4. Deploy. The right password sets a cookie for 30 days on that domain. Each domain asks once.
5. To open the site, delete the secret (`npx wrangler secret delete SITE_PASSWORD`) and deploy again.

The wording of the under-construction page is in `landing()` in `src/worker.mjs`.

While the password is on, the installer at `https://cubesatclass.org/start.sh` (and the old `cubesat.club` address that redirects there) needs it too (`curl -u :PASSWORD ...`). Point people to the GitHub Pages mirror instead, `https://steelhead99x.github.io/cubesat-classroom/start.sh`, which never needs the password. People without either can clone the repository and run `bash docs/start.sh`. The GitHub Pages copy under `docs/` is a public part of the repository and is not covered by the password; turn Pages off in the repository settings if it should not be reachable. One shared password keeps casual visitors out; it is not strong protection, so don't put anything private on the site.
