import { ROOM_CODE } from './room.mjs';

export function parseInvite(value, page) {
  const entry = value.trim();
  const privateCode = /^([A-Z2-9]{5})-([a-f0-9]{64})$/i.exec(entry);
  if (privateCode) {
    const code = privateCode[1].toUpperCase();
    return ROOM_CODE.test(code) ? { code, key: privateCode[2].toLowerCase() } : null;
  }
  const code = entry.toUpperCase().replace(/[\s-]/g, '');
  if (ROOM_CODE.test(code)) return { code, key: null };

  try {
    const url = new URL(entry);
    if (url.origin !== page.origin || url.pathname.replace(/\/$/, '') !== page.pathname.replace(/\/$/, '')) return null;
    const fragment = new URLSearchParams(url.hash.slice(1));
    const code = fragment.get('room')?.toUpperCase() ?? '';
    const key = fragment.get('key');
    return ROOM_CODE.test(code) ? { code, key } : null;
  } catch {
    return null;
  }
}
