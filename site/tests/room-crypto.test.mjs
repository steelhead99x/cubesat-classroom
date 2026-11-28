import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteKey, roomCrypto } from '../src/games/room-crypto.ts';

test('private room frames are encrypted, ordered, and rejected by a different key', async () => {
  const secret = inviteKey();
  globalThis.location = { hash: '#key=' + secret };
  try {
    const room = roomCrypto();
    const frames = [];
    const track = { writeJson: value => frames.push(value) };
    await Promise.all([room.write(track, { sequence: 1 }), room.write(track, { sequence: 2 })]);
    assert.equal(frames.length, 2);
    assert.notEqual(frames[0].iv, frames[1].iv);
    assert.doesNotMatch(JSON.stringify(frames), /sequence/);
    const reader = { readJson: async () => frames.shift() };
    assert.deepEqual(await room.read(reader), { sequence: 1 });
    assert.deepEqual(await room.read(reader), { sequence: 2 });
    globalThis.location.hash = '#key=' + inviteKey();
    await roomCrypto().write(track, 'another crew');
    globalThis.location.hash = '#key=' + secret;
    assert.equal(await room.read(reader), null);
    globalThis.location.hash = '#step-aim';
    await room.write(track, { sequence: 3 });
    assert.equal(typeof frames[0]?.payload, 'string');
    assert.deepEqual(await room.read(reader), { sequence: 3 });
    assert.equal(await room.read({ readJson: async () => ({ sequence: 3 }) }), null);
  } finally {
    delete globalThis.location;
  }
});

test('a keyed crew keeps its encryption when a new connection follows help navigation', async () => {
  const secret = inviteKey();
  const url = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + secret);
  globalThis.location = url;
  try {
    const { roomCrypto: newConnection } = await import('../src/games/room-crypto.ts?crew-navigation');
    url.hash = 'step-aim';
    const frames = [];
    await newConnection().write({ writeJson: frame => frames.push(frame) }, { private: true });
    assert.equal(typeof frames[0]?.payload, 'string');
  } finally {
    delete globalThis.location;
  }
});

test('missing and malformed private invite keys block connections and plaintext frames', async () => {
  try {
    for (const fragment of ['', '#key=', '#key=invalid']) {
      globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE&private=1' + fragment);
      const room = roomCrypto();
      assert.equal(room.invalidInvite, true);
      const frames = [];
      await room.write({ writeJson: frame => frames.push(frame) }, { private: true });
      assert.deepEqual(frames, []);
    }
    globalThis.location = new URL('https://example.test/games/hold-the-point/');
    assert.equal(roomCrypto().invalidInvite, false);
  } finally {
    delete globalThis.location;
  }
});
