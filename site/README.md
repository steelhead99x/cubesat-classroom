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

## Publish

For GitHub Pages, run `npm run build:github` from `site/` and commit the generated files in `docs/` along with the source changes. GitHub Pages serves `docs/` on `main` at `https://steelhead99x.github.io/cubesat-classroom/`, a mirror of the public site; the build uses that path for every link, and canonical URLs point to `cubesatclass.org`. If you give the mirror a domain of its own with `docs/CNAME`, the build switches to the domain root.

**Deploying today:** GitHub Actions is turned off for this repository (CI runs on PrairieDog with `scripts/ci.sh`; see `.prairiedog.toml`), so the Worker is deployed by hand from `site/`: `npm ci && npm run build && npx wrangler deploy`. Run `npm run build` right before deploying; `npm run build:github` writes to `dist-github/` and never touches `dist/`.

If Actions is turned back on, `.github/workflows/deploy-worker.yml` deploys the Worker after CI passes on `main`, once the repository secrets `CLOUDFLARE_API_TOKEN` (an API token from the "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID` are set. If the live quest guide is on, also set the repository variable `GUIDE_LIMITS_KV_ID` to the KV namespace id: `wrangler deploy` replaces bindings with the ones in its config, so a binding made only in the dashboard would be removed. You can also start it by hand from the Actions tab. To deploy from your own computer instead, run `npm run build` from `site/`. Use the checked-in Wrangler configuration to deploy `dist/` and `src/worker-entry.mjs` together. The Rockoon room binding and SQLite migration are part of that configuration.

## Rockoon Battle rooms

Online Rockoon Battle uses one Durable Object per five-character room code. The Worker saves the room's turn history and issues credentials that let a browser keep its seat after a reload. The room closes three hours after creation. Each shop and turn has a two-minute deadline. The earlier relay routes stay available to cached clients. Catch the Pass still uses the relay.

To try the room service locally, run `npm ci && npm run build` from `site/`, then `npx wrangler@4.166.0 dev --local`. Open the local Rockoon Battle page with `?mode=worker` in two separate browser profiles. Private invite links always open the encrypted game. Make a room in one profile, enter the code in the other, and start a match. After both players press **Done**, reload one browser and check that it returns to the same callsign and turn. You can also block one browser's connection and verify that a late shot leaves any settled turn unchanged.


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
