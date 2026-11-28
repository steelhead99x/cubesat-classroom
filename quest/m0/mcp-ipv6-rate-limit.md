# [S] Rate-limit IPv6 callers of the learning MCP server by their /64

## Goal

The learning MCP server at `https://mcp.cubesatclass.org/mcp` limits each caller to 300 requests a minute. Today the limit is keyed on the full caller address, so an IPv6 caller who rotates addresses inside the /64 their network hands them (most homes, phones and VPNs) gets a fresh budget on every request and never reaches the limit. Count IPv6 callers by their /64 prefix and IPv4 callers by their full address, without logging anything about the address.

## Plan

1. Add `mcp/src/ratekey.mjs` with `rateKey(ip)`: IPv4 becomes `v4:<address>`, IPv6 becomes `v6:<first four groups>::/64` (lowercased, zero groups expanded, brackets and zone ids removed), IPv4-mapped IPv6 (`::ffff:192.0.2.1`, also in hex form) becomes the IPv4 key, and anything missing or malformed becomes `unknown`.
2. Pass `rateKey(cf-connecting-ip)` to the `MCP_LIMIT` binding in `mcp/src/http.mjs`. The key goes only to the binding; the request log keeps its allowlisted labels and never sees it.
3. Update the limits text in `mcp/README.md` and the rate-limit findings in `mcp/SECURITY-REVIEW.md`.
4. Merge and deploy only with the project lead's OK.

### How to check

- [ ] `tests/ratekey.test.mjs` passes: IPv4 keeps the full address, IPv6 forms in one /64 give one key, mapped IPv6 gives the IPv4 key, and malformed input gives `unknown`.
- [ ] `tests/http.test.mjs` passes: rotating addresses inside one /64 reach 429, different /64s are counted separately, IPv4 is unchanged, IPv4-mapped IPv6 shares the IPv4 budget, and no log line contains any part of the address or the key.
- [ ] In `mcp/`, `npm run check` exits 0, and `quest --root . check` exits 0.
