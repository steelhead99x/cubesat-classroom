import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInvite } from '../src/games/rockoon-wars/invite.mjs';

const page = new URL('https://cubesatclass.org/games/rockoon-wars/');
const key = 'ab'.repeat(32);

test('private invite codes and links preserve both the room and encryption key', () => {
  const expected = { code: 'K7QX2', key };
  assert.deepEqual(parseInvite(' k7qx2-' + key.toUpperCase() + ' ', page), expected);
  assert.deepEqual(parseInvite(page.href + '?private=1#room=K7QX2&key=' + key, page), expected);
  assert.deepEqual(parseInvite('k7-qx2', page), { code: 'K7QX2', key: null });
  assert.equal(parseInvite('K7QX2-' + key.slice(1), page), null);
  assert.equal(parseInvite('https://example.org/games/rockoon-wars/#room=K7QX2&key=' + key, page), null);
});
