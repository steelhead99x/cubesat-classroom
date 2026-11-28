// The invite key lives in the URL fragment so the site and token endpoint never receive it.
const keys = new Map<string, Promise<CryptoKey>>();
const queues = new WeakMap<object, Promise<unknown>>();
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
  if (fragmentKey === null && new URLSearchParams(location.search).get('private') === '1') return '';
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
  return {
    invalidInvite: hex !== null && !validInviteKey(hex),
    read: (track: { readJson(): Promise<unknown> }) => readRoomJson(track, hex),
    write: (track: { writeJson(data: unknown): unknown }, data: unknown) => writeRoomJson(track, data, hex),
  };
}
async function readRoomJson(track: { readJson(): Promise<unknown> }, hex: string | null) {
  const msg = await track.readJson();
  if (hex === null || msg === undefined) return msg;
  try {
    const { iv, payload } = msg as { iv: string; payload: string };
    const bytes = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    if (iv.length !== 16 || payload.length > 2_000_000) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, await key(hex), bytes(payload));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { return null; }
}
function writeRoomJson(track: { writeJson(data: unknown): unknown }, data: unknown, hex: string | null) {
  if (hex === null) return track.writeJson(data);
  const json = JSON.stringify(data);
  const encode = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
  const pending = (queues.get(track) ?? Promise.resolve()).then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(hex), new TextEncoder().encode(json));
    track.writeJson({ iv: encode(iv), payload: encode(new Uint8Array(cipher)) });
  }).catch(() => { /* Discard an unsent frame. A private room never falls back to plaintext. */ });
  queues.set(track, pending);
  return pending;
}
