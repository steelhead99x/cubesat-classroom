import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteKey, roomCrypto } from '../src/games/room-crypto.ts';

test('private snapshots keep only one pending state while encryption is behind', async () => {
  const previousLocation = globalThis.location;
  const wallClock = Date.now;
  Date.now = () => 1_000_000;
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + inviteKey());
  const originalEncrypt = crypto.subtle.encrypt;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  let encryptions = 0;
  crypto.subtle.encrypt = async function (...args) {
    if (++encryptions === 1) {
      markStarted();
      await gate;
    }
    return originalEncrypt.apply(this, args);
  };
  try {
    const room = roomCrypto();
    const snapshots = [];
    const events = [];
    const stateTrack = { writeJson: value => snapshots.push(value) };
    const eventTrack = { writeJson: value => events.push(value) };
    const first = room.writeLatest(stateTrack, { position: 0 }, 'alice', 'station');
    await started;
    const mutable = { position: 0 };
    for (let position = 1; position <= 100; position++) {
      mutable.position = position;
      // Every queued caller observes the same drain rather than allocating a chain.
      assert.equal(room.writeLatest(stateTrack, mutable, 'alice', 'station'), first);
    }
    mutable.position = -1;
    assert.deepEqual(snapshots, []);
    await Promise.all([
      room.write(eventTrack, { outcome: 'first' }, 'alice', 'events'),
      room.write(eventTrack, { outcome: 'second' }, 'alice', 'events'),
    ]);
    release();
    await first;
    assert.equal(encryptions, 4);
    assert.equal(snapshots.length, 2);
    assert.equal(events.length, 2);
    for (const frame of [...snapshots, ...events]) {
      assert.deepEqual(Object.keys(frame), ['iv', 'payload', 'sequence', 'sentAt']);
    }
    const stateReader = { readJson: async () => snapshots.shift() };
    const eventReader = { readJson: async () => events.shift() };
    assert.deepEqual(await room.read(stateReader, 'alice', 'station'), { position: 0 });
    assert.deepEqual(await room.read(stateReader, 'alice', 'station'), { position: 100 });
    assert.deepEqual(await room.read(eventReader, 'alice', 'events'), { outcome: 'first' });
    assert.deepEqual(await room.read(eventReader, 'alice', 'events'), { outcome: 'second' });
    await room.writeLatest(stateTrack, { position: 101 }, 'alice', 'station');
    assert.deepEqual(await room.read(stateReader, 'alice', 'station'), { position: 101 });
  } finally {
    release();
    crypto.subtle.encrypt = originalEncrypt;
    Date.now = wallClock;
    if (previousLocation === undefined) delete globalThis.location;
    else globalThis.location = previousLocation;
  }
});

test('a closed private track does not leak and another track can send immediately', async () => {
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + inviteKey());
  try {
    const room = roomCrypto();
    const old = { writeJson() { throw new Error('track closed'); } };
    const queued = room.writeLatest(old, { position: 1 }, 'alice', 'station');
    room.writeLatest(old, { position: 2 }, 'alice', 'station');
    const frames = [];
    await room.writeLatest({ writeJson: value => frames.push(value) }, { position: 3 }, 'alice/new', 'station');
    await queued;
    assert.equal(frames.length, 1);
    assert.equal(typeof frames[0].payload, 'string');
    assert.equal(frames[0].position, undefined);
  } finally {
    delete globalThis.location;
  }
});

test('public snapshots are written synchronously with the existing wire shape', () => {
  globalThis.location = new URL('https://example.test/games/hold-the-point/');
  try {
    const room = roomCrypto();
    const frames = [];
    const track = { writeJson: value => frames.push(value) };
    room.writeLatest(track, { position: 1 }, 'alice', 'station');
    room.writeLatest(track, { position: 2 }, 'alice', 'station');
    assert.deepEqual(frames, [{ position: 1 }, { position: 2 }]);
  } finally {
    delete globalThis.location;
  }
});
