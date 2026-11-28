import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteKey, readRoomJson, writeRoomJson } from '../src/games/room-crypto.ts';

test('private room frames are encrypted, ordered, and rejected by a different key', async () => {
  const secret = inviteKey();
  globalThis.location = { hash: '#key=' + secret };
  try {
    const frames = [];
    const track = { writeJson: value => frames.push(value) };
    await Promise.all([writeRoomJson(track, { sequence: 1 }), writeRoomJson(track, { sequence: 2 })]);
    assert.equal(frames.length, 2);
    assert.notEqual(frames[0].iv, frames[1].iv);
    assert.doesNotMatch(JSON.stringify(frames), /sequence/);
    const reader = { readJson: async () => frames.shift() };
    assert.deepEqual(await readRoomJson(reader), { sequence: 1 });
    assert.deepEqual(await readRoomJson(reader), { sequence: 2 });
    globalThis.location.hash = '#key=' + inviteKey();
    await writeRoomJson(track, 'another crew');
    globalThis.location.hash = '#key=' + secret;
    assert.equal(await readRoomJson(reader), null);
    assert.equal(await readRoomJson({ readJson: async () => ({ sequence: 3 }) }), null);
  } finally {
    delete globalThis.location;
  }
});
