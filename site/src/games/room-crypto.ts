// The invite key lives in the URL fragment so the site and token endpoint never receive it.
const keys = new Map<string, Promise<CryptoKey>>();
type RoomWriter = { writeJson(data: unknown): unknown };
type SnapshotQueue = { next?: () => Promise<void>; drained: Promise<void> };
const queues = new WeakMap<object, Promise<unknown>>();
const latestQueues = new WeakMap<RoomWriter, SnapshotQueue>();
const encoder = new TextEncoder();
const FRESHNESS_MS = 45_000;
const CONTROL_PAYLOAD_MAX = 1_024;
const STORAGE_PREFIX = 'csc-encrypted-sequences:';
const pendingCheckpoints = new Map<string, () => string>();
let checkpointTimer: ReturnType<typeof setTimeout> | undefined;

function flushCheckpoints() {
  clearTimeout(checkpointTimer);
  checkpointTimer = undefined;
  for (const [name, serialize] of pendingCheckpoints) {
    try { sessionStorage.setItem(name, serialize()); } catch { /* Storage may be unavailable. */ }
  }
  pendingCheckpoints.clear();
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushCheckpoints);

const crewInvite = typeof location === 'undefined' ? null : new URL(location.href);
const crewCode = crewInvite?.searchParams.get('crew');
const crewKey = crewCode && crewInvite
  ? new URLSearchParams(crewInvite.hash.slice(1)).get('key')
  : null;
export const PRIVATE_INVITE_ERROR = 'Open the full private invite link again to reconnect.';
export const validInviteKey = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function inviteKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
}
function roomKey() {
  // Keep a keyed crew invite across mode switches, even if a help anchor replaced the hash.
  if (crewKey !== null && new URLSearchParams(location.search).get('crew') === crewCode) return crewKey;
  const fragmentKey = new URLSearchParams(location.hash.slice(1)).get('key');
  const query = new URLSearchParams(location.search);
  if (fragmentKey === null && (query.get('private') === '1' || query.has('crew'))) return '';
  return fragmentKey;
}
function key(hex: string) {
  if (!keys.has(hex)) {
    if (!validInviteKey(hex)) throw new Error('Invalid room key');
    const bytes = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
    keys.set(hex, crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  return keys.get(hex)!;
}
export function roomCrypto() {
  // Read once, before the relay starts. Navigation within the page must not change the mode.
  const hex = roomKey();
  const url = typeof location === 'undefined' ? null : location;
  const scope = [url?.pathname?.replace(/\/$/, '') ?? '', new URLSearchParams(url?.search).get('crew')
    ?? new URLSearchParams(url?.hash?.slice(1)).get('room') ?? ''];
  let now = () => Date.now();
  let sequence = 0;
  let publisher = '';
  let control: { writeJson(data: unknown): unknown } | undefined;
  const storageKey = STORAGE_PREFIX + JSON.stringify(scope);
  const received = new Map<string, [number, number]>();
  if (hex !== null) {
    try {
      const records = JSON.parse(pendingCheckpoints.get(storageKey)?.() ?? sessionStorage.getItem(storageKey) ?? '[]');
      for (const [context, sequence, sentAt] of records) received.set(context, [sequence, sentAt]);
    } catch { /* Storage may be disabled. This connection still tracks sequences. */ }
  }
  const subscriptions = new WeakMap<object, { since: number; highest: number }>();
  const serialize = () => JSON.stringify([...received].map(([context, state]) => [context, ...state]));
  const save = () => {
    pendingCheckpoints.set(storageKey, serialize);
    checkpointTimer ??= setTimeout(flushCheckpoints, 1_000);
  };
  const context = (sender: string, track: string) => JSON.stringify([scope, sender, track]);
  type Control = { kind: 'challenge' | 'proof'; to: string; nonce: string; floor?: number };
  const controlQueue = new Map<string, Control>();
  let sending = false;
  let nextControl = 0;
  async function drainControl() {
    if (sending) return;
    sending = true;
    try {
      while (hex !== null && control && controlQueue.size) {
        const output = control;
        const delay = nextControl - performance.now();
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        if (output !== control) continue;
        const next = controlQueue.entries().next().value;
        if (!next) break;
        const [id, message] = next;
        controlQueue.delete(id);
        nextControl = performance.now() + 125;
        await writeRoomJson(output, message, hex, context(publisher, 'freshness'), now, ++sequence);
      }
    } finally {
      sending = false;
    }
  }
  function sendControl(message: Control) {
    if (hex === null || !control) return;
    const id = `${message.kind}/${message.to}`;
    if (!controlQueue.has(id) && controlQueue.size >= 128) return;
    controlQueue.set(id, message);
    void drainControl();
  }
  return {
    privateRoom: hex !== null,
    startProof(sender: string, track: { writeJson(data: unknown): unknown }) {
      publisher = sender;
      control = track;
    },
    stopProof() { control = undefined; controlQueue.clear(); },
    followProof(peer: string, subscribe: () => { readJson(): Promise<unknown>; close(): void }) {
      let floor: number | undefined;
      let closed = false;
      let track: ReturnType<typeof subscribe> | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let reopen: ReturnType<typeof setTimeout> | undefined;
      let verificationDeadline: ReturnType<typeof setTimeout> | undefined;
      let reopenDelay = 1_000;
      let settle = () => {};
      let ready = new Promise<void>(resolve => { settle = resolve; });
      let lastRequest = -Infinity;

      async function watch() {
        const nonce = crypto.randomUUID();
        let retryDelay = 1_000;
        const challenge = () => {
          if (closed || floor !== undefined) return;
          sendControl({ kind: 'challenge', to: peer, nonce });
          retry = setTimeout(challenge, retryDelay);
          retryDelay = Math.min(8_000, retryDelay * 2);
        };
        try {
          track = subscribe();
          const subscribedTrack = track;
          verificationDeadline = setTimeout(() => subscribedTrack.close(), FRESHNESS_MS);
          challenge();
          while (!closed) {
            const raw = await track.readJson();
            if (closed || raw === undefined) break;
            const message = hex === null ? null : await decryptFrame(raw, hex, context(peer, 'freshness'), CONTROL_PAYLOAD_MAX);
            if (closed || !message || typeof message !== 'object') continue;
            const { kind, to, nonce: receivedNonce, floor: providedFloor } = message as Record<string, unknown>;
            if (to !== publisher || typeof receivedNonce !== 'string' || !/^[a-f0-9-]{36}$/.test(receivedNonce)) continue;
            if (kind === 'challenge' && performance.now() - lastRequest > 500) {
              lastRequest = performance.now();
              sendControl({ kind: 'proof', to: peer, nonce: receivedNonce, floor: sequence });
            }
            if (kind === 'proof' && receivedNonce === nonce && floor === undefined &&
                typeof providedFloor === 'number' && Number.isSafeInteger(providedFloor) && providedFloor >= 0) {
              floor = providedFloor;
              clearTimeout(verificationDeadline);
              clearTimeout(retry);
              settle();
            }
          }
        } catch { /* Retry while this peer's broadcast is still present. */ }
        clearTimeout(verificationDeadline);
        clearTimeout(retry);
        if (closed) return;
        track?.close();
        track = undefined;
        if (floor !== undefined) ready = new Promise<void>(resolve => { settle = resolve; });
        floor = undefined;
        reopen = setTimeout(() => void watch(), reopenDelay);
        reopenDelay = Math.min(8_000, reopenDelay * 2);
      }

      void watch();
      return {
        get ready() { return ready; },
        floor: () => floor,
        close() {
          closed = true;
          floor = undefined;
          clearTimeout(retry);
          clearTimeout(reopen);
          clearTimeout(verificationDeadline);
          controlQueue.delete(`challenge/${peer}`);
          controlQueue.delete(`proof/${peer}`);
          settle();
          track?.close();
        },
      };
    },
    setClock(serverNow: number | undefined, sentAt: number) {
      if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) return;
      const offset = serverNow - (performance.now() + sentAt) / 2;
      now = () => performance.now() + offset;
    },
    invalidInvite: hex !== null && !validInviteKey(hex),
    read: (track: { readJson(): Promise<unknown> }, sender: string, name: string, proof?: { ready: Promise<void>; floor(): number | undefined }) => {
      let subscription = subscriptions.get(track);
      if (!subscription) {
        subscription = { since: Math.floor(now()), highest: 0 };
        subscriptions.set(track, subscription);
      }
      return readRoomJson(track, hex, context(sender, name), received, now, save, subscription, proof);
    },
    write: (track: RoomWriter, data: unknown, sender: string, name: string) =>
      writeRoomJson(track, data, hex, context(sender, name), now, ++sequence),
    // A dedicated full-snapshot track may skip intermediate states. Keep commands, results,
    // and proofs on ordered tracks using write(), so they are never replaced.
    writeLatest: (track: RoomWriter, data: unknown, sender: string, name: string) =>
      writeLatestRoomJson(track, data, hex, context(sender, name), now, ++sequence),
  };
}
async function readRoomJson(track: { readJson(): Promise<unknown> }, hex: string | null, context: string, received: Map<string, [number, number]>, now: () => number, save: () => void, subscription: { since: number; highest: number }, proof?: { ready: Promise<void>; floor(): number | undefined }) {
  const msg = await track.readJson();
  if (hex === null || msg === undefined) return msg;
  try {
    const { sequence, sentAt } = msg as { sequence: number; sentAt: number };
    const time = now();
    if (proof && proof.floor() === undefined) await proof.ready;
    const floor = proof?.floor();
    if (proof && floor === undefined) return undefined;
    if (!Number.isSafeInteger(sentAt) || (!proof && (sentAt < subscription.since || Math.abs(time - sentAt) > FRESHNESS_MS))) return null;
    const last = () => Math.max(floor ?? 0, subscription.highest, received.get(context)?.[0] ?? 0);
    if (!Number.isSafeInteger(sequence) || sequence <= last()) return null;
    const parsed = await decryptFrame(msg, hex, context);
    if (parsed === null || sequence <= last() || (proof && proof.floor() !== floor)) return null;
    for (const [entry, [, timestamp]] of received) {
      if (timestamp < time - FRESHNESS_MS) received.delete(entry);
    }
    subscription.highest = sequence;
    received.set(context, [sequence, sentAt]);
    save();
    return parsed;
  } catch { return null; }
}
async function decryptFrame(msg: unknown, hex: string, context: string, maxPayload = 2_000_000): Promise<unknown> {
  try {
    const { iv, payload, sequence, sentAt } = msg as { iv: string; payload: string; sequence: number; sentAt: number };
    if (typeof iv !== 'string' || typeof payload !== 'string' || iv.length !== 16 || payload.length > maxPayload ||
        !Number.isSafeInteger(sequence) || sequence <= 0 || !Number.isSafeInteger(sentAt)) return null;
    const bytes = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    const additionalData = encoder.encode(JSON.stringify([context, sequence, sentAt]));
    const plain = await crypto.subtle.decrypt({ additionalData, name: 'AES-GCM', iv: bytes(iv) }, await key(hex), bytes(payload));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { return null; }
}

async function writeEncryptedRoomJson(track: RoomWriter, json: string, hex: string, context: string, now: () => number, sequence: number) {
  try {
    const sentAt = Math.floor(now());
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = encoder.encode(JSON.stringify([context, sequence, sentAt]));
    const cipher = await crypto.subtle.encrypt({ additionalData, name: 'AES-GCM', iv }, await key(hex), encoder.encode(json));
    const encode = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
    track.writeJson({ iv: encode(iv), payload: encode(new Uint8Array(cipher)), sequence, sentAt });
  } catch { /* Discard an unsent frame. A private room never falls back to plaintext. */ }
}

function writeRoomJson(track: RoomWriter, data: unknown, hex: string | null, context: string, now: () => number, sequence: number) {
  if (hex === null) return track.writeJson(data);
  const json = JSON.stringify(data);
  const pending = (queues.get(track) ?? Promise.resolve()).then(() =>
    writeEncryptedRoomJson(track, json, hex, context, now, sequence));
  queues.set(track, pending);
  return pending;
}

function writeLatestRoomJson(track: RoomWriter, data: unknown, hex: string | null, context: string, now: () => number, sequence: number) {
  if (hex === null) return track.writeJson(data);
  // Capture the sample while its caller still owns it. Only one serialized snapshot can
  // wait while the active one encrypts, even if the browser pauses crypto for a while.
  const json = JSON.stringify(data);
  const send = () => writeEncryptedRoomJson(track, json, hex, context, now, sequence);
  const active = latestQueues.get(track);
  if (active) {
    active.next = send;
    return active.drained;
  }
  const queue: SnapshotQueue = { next: send, drained: Promise.resolve() };
  latestQueues.set(track, queue);
  queue.drained = (async () => {
    let snapshot = queue.next;
    while (snapshot) {
      queue.next = undefined;
      await snapshot();
      snapshot = queue.next;
    }
    latestQueues.delete(track);
  })();
  return queue.drained;
}
