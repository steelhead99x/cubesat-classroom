import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteKey, roomCrypto } from '../src/games/room-crypto.ts';

test('private room frames are encrypted, ordered, and rejected by a different key', async () => {
  const secret = inviteKey();
  const before = Date.now;
  Date.now = () => 1_000_000;
  globalThis.location = { hash: '#key=' + secret };
  try {
    const room = roomCrypto();
    const frames = [];
    const track = { writeJson: value => frames.push(value) };
    await Promise.all([room.write(track, { order: 1 }, 'alice/session', 'events'), room.write(track, { order: 2 }, 'alice/session', 'events')]);
    assert.equal(frames.length, 2);
    assert.notEqual(frames[0].iv, frames[1].iv);
    assert.doesNotMatch(JSON.stringify(frames), /order/);
    const first = frames[0];
    const readFirst = { readJson: async () => first };
    const reader = { readJson: async () => frames.shift() };
    assert.equal(await room.read(readFirst, 'bob/session', 'events'), null);
    assert.equal(await room.read(readFirst, 'alice/session', 'station'), null);
    assert.deepEqual(await room.read(reader, 'alice/session', 'events'), { order: 1 });
    assert.equal(await room.read(readFirst, 'alice/session', 'events'), null);
    assert.deepEqual(await room.read(reader, 'alice/session', 'events'), { order: 2 });
    globalThis.location.hash = '#key=' + inviteKey();
    await roomCrypto().write(track, 'another crew', 'alice/session', 'events');
    globalThis.location.hash = '#key=' + secret;
    assert.equal(await room.read(reader, 'alice/session', 'events'), null);
    globalThis.location.hash = '#step-aim';
    await room.write(track, { order: 3 }, 'alice/session', 'events');
    assert.equal(typeof frames[0]?.payload, 'string');
    assert.deepEqual(await room.read(reader, 'alice/session', 'events'), { order: 3 });
    assert.equal(await room.read({ readJson: async () => ({ order: 3 }) }, 'alice/session', 'events'), null);
  } finally {
    Date.now = before;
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
    await newConnection().write({ writeJson: frame => frames.push(frame) }, { private: true }, 'alice/session', 'events');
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
      await room.write({ writeJson: frame => frames.push(frame) }, { private: true }, 'alice/session', 'events');
      assert.deepEqual(frames, []);
    }
    globalThis.location = new URL('https://example.test/games/hold-the-point/');
    assert.equal(roomCrypto().invalidInvite, false);
  } finally {
    delete globalThis.location;
  }
});

test('a crew frame cannot cross room codes even if the key is reused', async () => {
  const secret = inviteKey();
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + secret);
  try {
    const frames = [];
    await roomCrypto().write({ writeJson: value => frames.push(value) }, 'reading', 'alice', 'events');
    globalThis.location.searchParams.set('crew', 'FGHJK');
    assert.equal(await roomCrypto().read({ readJson: async () => frames[0] }, 'alice', 'events'), null);
  } finally {
    delete globalThis.location;
  }
});

test('private frames expire and seen sequences survive a reload', async () => {
  const secret = inviteKey();
  const records = new Map();
  const before = Date.now;
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: name => records.get(name),
    setItem: (name, value) => records.set(name, value),
  } });
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + secret);
  try {
    Date.now = () => 1_000_000;
    const frames = [];
    await roomCrypto().write({ writeJson: frame => frames.push(frame) }, 'reading', 'alice', 'events');
    const reader = { readJson: async () => frames[0] };
    Date.now = () => 1_001_000;
    assert.equal(await roomCrypto().read(reader, 'alice', 'events'), null);
    Date.now = () => 1_000_000;
    assert.equal(await roomCrypto().read(reader, 'alice', 'events'), 'reading');
    assert.equal(await roomCrypto().read(reader, 'alice', 'events'), null);
    records.clear();
    Date.now = () => 1_046_000;
    assert.equal(await roomCrypto().read(reader, 'alice', 'events'), null);
  } finally {
    Date.now = before;
    if (storage) Object.defineProperty(globalThis, 'sessionStorage', storage);
    else delete globalThis.sessionStorage;
    delete globalThis.location;
  }
});

test('private gameplay waits for a fresh challenge response and skips pre-challenge frames', async () => {
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=ABCDE#key=' + inviteKey());
  const wire = () => {
    const frames = [];
    const readers = [];
    return {
      latest: undefined,
      writeJson(frame) { this.latest = frame; if (readers.length) readers.shift()(frame); else frames.push(frame); },
      readJson() { return frames.length ? Promise.resolve(frames.shift()) : new Promise(resolve => readers.push(resolve)); },
      close() { for (const read of readers.splice(0)) read(undefined); },
    };
  };
  const a = roomCrypto(), b = roomCrypto();
  const aControl = wire(), bControl = wire(), data = wire();
  a.startProof('alice', aControl);
  b.startProof('bob', bControl);
  await a.write(data, 'previous move', 'alice', 'events');
  let fromA, fromB;
  let subscriptions = 0;
  try {
    fromA = b.followProof('alice', () => { subscriptions++; return aControl; });
    const pending = b.read(data, 'alice', 'events', fromA);
    await a.write(data, 'another old move', 'alice', 'events');
    fromB = a.followProof('bob', () => bControl);
    for (let n = 0; n < 300 && (fromA.floor() === undefined || fromB.floor() === undefined); n++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.ok(fromA.floor() >= 2);
    assert.equal(await pending, null);
    assert.equal(await b.read(data, 'alice', 'events', fromA), null);
    const wallClock = Date.now;
    try {
      Date.now = () => wallClock() - 120_000;
      await a.write(data, 'new move', 'alice', 'events');
    } finally {
      Date.now = wallClock;
    }
    assert.equal(await b.read(data, 'alice', 'events', fromA), 'new move');
    const replay = data.latest;
    const otherTrack = wire();
    await a.write(otherTrack, 'station update', 'alice', 'station');
    assert.equal(await b.read(otherTrack, 'alice', 'station', fromA), 'station update');
    data.writeJson(replay);
    assert.equal(await b.read(data, 'alice', 'events', fromA), null);
    aControl.close();
    for (let n = 0; n < 350 && (subscriptions !== 2 || fromA.floor() === undefined); n++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.equal(subscriptions, 2);
    assert.ok(fromA.floor() >= replay.sequence);
    await a.write(data, 'move after reopening', 'alice', 'events');
    assert.equal(await b.read(data, 'alice', 'events', fromA), 'move after reopening');

  } finally {
    fromA?.close();
    fromB?.close();
    delete globalThis.location;
  }
});

test('a gameplay frame above the authenticated floor survives an in-flight proof', async () => {
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=FGHJK#key=' + inviteKey());
  try {
    const sender = roomCrypto(), receiver = roomCrypto();
    let frame;
    await sender.write({ writeJson: value => { frame = value; } }, 'packet', 'alice', 'events');
    let floor;
    let resolve;
    const ready = new Promise(done => { resolve = done; });
    let settled = false;
    const pending = receiver.read({ readJson: async () => frame }, 'alice', 'events',
      { ready, floor: () => floor }).then(result => { settled = true; return result; });
    await new Promise(done => setImmediate(done));
    assert.equal(settled, false);
    floor = 0;
    resolve();
    assert.equal(await pending, 'packet');
  } finally {
    delete globalThis.location;
  }
});

test('a silent authentication track closes and reopens after the verification deadline', async () => {
  globalThis.location = new URL('https://example.test/games/hold-the-point/?crew=TIME2#key=' + inviteKey());
  const setTimer = globalThis.setTimeout;
  const deadlines = [];
  globalThis.setTimeout = (callback, ms, ...args) => {
    if (ms === 45_000) deadlines.push(callback);
    return setTimer(callback, ms === 1_000 ? 5 : ms, ...args);
  };
  let opened = 0;
  let proof;
  try {
    const room = roomCrypto();
    room.startProof('bob', { writeJson() {} });
    proof = room.followProof('alice', () => {
      opened++;
      let end;
      const pending = new Promise(resolve => { end = resolve; });
      return { readJson: () => pending, close: () => end(undefined) };
    });
    assert.equal(opened, 1);
    deadlines[0]();
    for (let i = 0; i < 20 && opened < 2; i++) await new Promise(resolve => setTimer(resolve, 5));
    assert.equal(opened, 2);
    assert.equal(proof.floor(), undefined);
  } finally {
    proof?.close();
    globalThis.setTimeout = setTimer;
    delete globalThis.location;
  }
});
