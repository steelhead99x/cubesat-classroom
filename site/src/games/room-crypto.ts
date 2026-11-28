// The invite key lives in the URL fragment so the site and token endpoint never receive it.
const keys = new Map<string, Promise<CryptoKey>>();
const queues = new WeakMap<object, { pending: Promise<unknown>; sequence: number }>();
const encoder = new TextEncoder();
const FRESHNESS_MS = 45_000;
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
  const storageKey = STORAGE_PREFIX + JSON.stringify(scope);
  const received = new Map<string, [number, number]>();
  if (hex !== null) {
    try {
      const records = JSON.parse(pendingCheckpoints.get(storageKey)?.() ?? sessionStorage.getItem(storageKey) ?? '[]');
      for (const [context, sequence, sentAt] of records) received.set(context, [sequence, sentAt]);
    } catch { /* Storage may be disabled. This connection still tracks sequences. */ }
  }
  const subscriptions = new WeakMap<object, number>();
  const serialize = () => JSON.stringify([...received].map(([context, state]) => [context, ...state]));
  const save = () => {
    pendingCheckpoints.set(storageKey, serialize);
    checkpointTimer ??= setTimeout(flushCheckpoints, 1_000);
  };
  const context = (sender: string, track: string) => JSON.stringify([scope, sender, track]);
  return {
    setClock(serverNow: number | undefined, sentAt: number) {
      if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) return;
      const offset = serverNow - (performance.now() + sentAt) / 2;
      now = () => performance.now() + offset;
    },
    invalidInvite: hex !== null && !validInviteKey(hex),
    read: (track: { readJson(): Promise<unknown> }, sender: string, name: string) => {
      let subscribedAt = subscriptions.get(track);
      if (subscribedAt === undefined) {
        subscribedAt = Math.floor(now());
        subscriptions.set(track, subscribedAt);
      }
      return readRoomJson(track, hex, context(sender, name), received, now, save, subscribedAt);
    },
    write: (track: { writeJson(data: unknown): unknown }, data: unknown, sender: string, name: string) =>
      writeRoomJson(track, data, hex, context(sender, name), now),
  };
}
async function readRoomJson(track: { readJson(): Promise<unknown> }, hex: string | null, context: string, received: Map<string, [number, number]>, now: () => number, save: () => void, subscribedAt: number) {
  const msg = await track.readJson();
  if (hex === null || msg === undefined) return msg;
  try {
    const { iv, payload, sequence, sentAt } = msg as { iv: string; payload: string; sequence: number; sentAt: number };
    const bytes = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    if (iv.length !== 16 || payload.length > 2_000_000) return null;
    const time = now();
    if (!Number.isSafeInteger(sentAt) || sentAt < subscribedAt || Math.abs(time - sentAt) > FRESHNESS_MS) return null;
    const last = () => received.get(context)?.[0] ?? 0;
    if (!Number.isSafeInteger(sequence) || sequence <= last()) return null;
    const additionalData = encoder.encode(JSON.stringify([context, sequence, sentAt]));
    const plain = await crypto.subtle.decrypt({ additionalData, name: 'AES-GCM', iv: bytes(iv) }, await key(hex), bytes(payload));
    if (sequence <= last()) return null;
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    for (const [entry, [, timestamp]] of received) {
      if (timestamp < time - FRESHNESS_MS) received.delete(entry);
    }
    received.set(context, [sequence, sentAt]);
    save();
    return parsed;
  } catch { return null; }
}
function writeRoomJson(track: { writeJson(data: unknown): unknown }, data: unknown, hex: string | null, context: string, now: () => number) {
  if (hex === null) return track.writeJson(data);
  const json = JSON.stringify(data);
  const encode = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
  const queue = queues.get(track) ?? { pending: Promise.resolve(), sequence: 0 };
  const sequence = ++queue.sequence;
  queue.pending = queue.pending.then(async () => {
    const sentAt = Math.floor(now());
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = encoder.encode(JSON.stringify([context, sequence, sentAt]));
    const cipher = await crypto.subtle.encrypt({ additionalData, name: 'AES-GCM', iv }, await key(hex), encoder.encode(json));
    track.writeJson({ iv: encode(iv), payload: encode(new Uint8Array(cipher)), sequence, sentAt });
  }).catch(() => { /* Discard an unsent frame. A private room never falls back to plaintext. */ });
  queues.set(track, queue);
  return queue.pending;
}
