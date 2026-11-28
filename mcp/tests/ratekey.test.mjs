// Unit tests for the rate-limit key: IPv4 per address, IPv6 per /64, mapped IPv6 as IPv4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rateKey } from '../src/ratekey.mjs';

test('IPv4 keeps the full address', () => {
  assert.equal(rateKey('203.0.113.7'), 'v4:203.0.113.7');
  assert.equal(rateKey(' 10.0.0.1 '), 'v4:10.0.0.1');
});

test('IPv6 is cut to its /64 and normalized', () => {
  const k = 'v6:2001:db8:1:2::/64';
  for (const ip of ['2001:db8:1:2::1', '2001:0db8:0001:0002:ffff:ffff:ffff:ffff', '2001:DB8:1:2:0:0:0:0', '[2001:db8:1:2::9]', '2001:db8:1:2::1%eth0']) {
    assert.equal(rateKey(ip), k, ip);
  }
  assert.equal(rateKey('::1'), 'v6:0:0:0:0::/64');
  assert.equal(rateKey('2001:db8::'), 'v6:2001:db8:0:0::/64');
  assert.equal(rateKey('64:ff9b::192.0.2.1'), 'v6:64:ff9b:0:0::/64', 'NAT64 is IPv6, not mapped');
});

test('IPv4-mapped IPv6 becomes the IPv4 key', () => {
  assert.equal(rateKey('::ffff:192.0.2.1'), 'v4:192.0.2.1');
  assert.equal(rateKey('::ffff:c000:201'), 'v4:192.0.2.1');
  assert.equal(rateKey('0:0:0:0:0:ffff:192.0.2.1'), 'v4:192.0.2.1');
});

test('anything else is "unknown"', () => {
  for (const ip of [null, undefined, '', 'localhost', '1.2.3', '01.2.3.4', '256.0.0.1', '1:2:3:4:5:6:7:8:9', '1::2::3', 'g::1', '::ffff:999.1.1.1', '12345::1', 'a'.repeat(80)]) {
    assert.equal(rateKey(ip), 'unknown', String(ip));
  }
});
