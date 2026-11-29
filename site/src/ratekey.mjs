// Copy of mcp/src/ratekey.mjs (the learning connector uses the same rule). A test in
// site/tests/ratekey.test.mjs keeps the two files identical below this header.

// Rate-limit key for a caller address. IPv4 counts per full address. IPv6 counts per /64,
// because one home, phone or VPN user is normally handed a whole /64 and can rotate through
// it freely. IPv4-mapped IPv6 (::ffff:192.0.2.1) counts as the IPv4 address. The key is only
// passed to the rate limit binding; it is never logged or returned.

const V4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** @param {string} s @returns {number[] | null} the eight 16-bit groups, or null if invalid */
function parseV6(s) {
  // An embedded IPv4 tail (::ffff:192.0.2.1) becomes two hex groups first.
  const cut = s.lastIndexOf(':');
  const tail = s.slice(cut + 1);
  if (tail.includes('.')) {
    if (!V4.test(tail)) return null;
    const b = tail.split('.').map(Number);
    s = `${s.slice(0, cut + 1)}${((b[0] << 8) | b[1]).toString(16)}:${((b[2] << 8) | b[3]).toString(16)}`;
  }
  const parts = s.split('::');
  if (parts.length > 2) return null;
  const side = (/** @type {string} */ p) => (p === '' ? [] : p.split(':'));
  const head = side(parts[0]);
  const rest = parts.length === 2 ? side(parts[1]) : [];
  if (![...head, ...rest].every(h => /^[0-9a-f]{1,4}$/.test(h))) return null;
  const missing = 8 - head.length - rest.length;
  if (parts.length === 2 ? missing < 1 : missing !== 0) return null;
  return [...head, ...Array(missing).fill('0'), ...rest].map(h => parseInt(h, 16));
}

/** @param {string | null | undefined} raw  the cf-connecting-ip header */
export function rateKey(raw) {
  if (typeof raw !== 'string') return 'unknown';
  let ip = raw.trim().toLowerCase();
  if (ip.length > 64) return 'unknown';
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  ip = ip.replace(/%.*$/, ''); // zone id
  if (V4.test(ip)) return `v4:${ip}`;
  if (!ip.includes(':')) return 'unknown';
  const g = parseV6(ip);
  if (!g) return 'unknown';
  if (g.slice(0, 5).every(x => x === 0) && g[5] === 0xffff) {
    return `v4:${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  }
  return `v6:${g.slice(0, 4).map(x => x.toString(16)).join(':')}::/64`;
}
