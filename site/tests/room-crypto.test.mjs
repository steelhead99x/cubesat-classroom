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
