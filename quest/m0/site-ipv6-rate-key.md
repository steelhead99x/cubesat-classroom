# [S] Count site rate limits per IPv6 /64, like the learning connector

## Goal

The site Worker's limits are keyed the same way as the learning connector's (`mcp/src/ratekey.mjs`): IPv4 per address, IPv6 per /64. One home, phone or VPN user is handed a whole /64 and can rotate through it, so a per-address key let one caller mint unlimited game relay tokens (`POST /api/games/moq-token`, `GAME_TOKEN_LIMIT`), try unlimited preview passwords (`UNLOCK_LIMIT` and the daily wrong-guess count) and get around the guide's network cap.

## Plan

1. Copy `mcp/src/ratekey.mjs` to `site/src/ratekey.mjs` with a two-line header, and add a test that keeps the two files identical below it.
2. Key `GAME_TOKEN_LIMIT` in `site/src/games-token.mjs` with `rateKey(cf-connecting-ip)`.
3. In `site/src/worker.mjs`, use `rateKey` for `UNLOCK_LIMIT`, the hashed daily wrong-guess key, and the guide's hashed network cap. The key is only hashed or passed to the binding; it is never logged or returned.
4. Add `site/tests/ratekey.test.mjs`. Do not add or modify `.github/workflows`.

### How to check

- [ ] `npm test` in `site/` passes, including `ratekey.test.mjs`: four addresses in one /64 get 200, 200, 429, 429 from the token endpoint with a limit of 2, the next /64 gets 200, and the limiter only ever sees `v6:…::/64`.
- [ ] A preview password attempt from `2001:db8:5:5::7` reaches `UNLOCK_LIMIT` as `v6:2001:db8:5:5::/64`.
- [ ] `site/src/ratekey.mjs` matches `mcp/src/ratekey.mjs` below its header.
- [ ] `npm run build` completes and `quest --root . check` exits 0.
