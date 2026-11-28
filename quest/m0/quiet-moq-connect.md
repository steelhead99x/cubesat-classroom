# [S] Keep the games' MoQ connect quiet on networks without UDP

## Goal

Game pages stop printing "Failed to establish a connection to https://cdn.moq.pro/…" on every visit from a network that blocks UDP. Where QUIC works, the games still connect over WebTransport, as before.

## Plan

1. What we found (28 Nov 2026):
   - `@moq/net` 0.4.8 already tries WebTransport only when `WebTransport` exists (and not on WebKit). It gives QUIC a 500 ms head start, then races a WebSocket.
   - From a QUIC-capable client (headless Chrome 158 on a home network), WebTransport to `https://cdn.moq.pro/hikd/games/hold-the-point/live` was ready in 112–183 ms (ALPN `moq-lite-03`) and the class room went live with no console error. The URL, certificate and path are fine.
   - From a client whose network drops UDP, Chrome logs `net::ERR_QUIC_PROTOCOL_ERROR.QUIC_NETWORK_IDLE_TIMEOUT` and the WebSocket wins. The browser writes that line itself, so page code cannot catch it.
2. Add `site/src/games/relay-connect.ts`. When WebSocket wins the race, it remembers that for 24 hours in `localStorage` and skips the WebTransport attempt on later connects from that browser. A WebTransport win clears the flag. After a day it tries QUIC again.
3. Use it in the class-room `net.ts` for Hold the Point (also used by the three field games), Keep the Lights On, Make the Link, Pick the Orbit and Read the Beacon. Catch the Pass and Rockoon Battle are being reworked in other pull requests and can adopt it after.
4. Do not edit `.github/workflows`. Do not merge or deploy this pull request automatically.

### How to check

- [ ] `npm test` in `site/` passes, including `tests/relay-connect.test.mjs`. `npm run build` and `npm run build:github` complete.
- [ ] On a network without UDP, the first visit still logs one QUIC timeout. A second visit in the same browser joins over WebSocket with no console error.
- [ ] On a QUIC network, the class room still connects over WebTransport, and nothing is stored.
- [ ] `quest --root . check` exits 0, and the pull request was not merged automatically.
