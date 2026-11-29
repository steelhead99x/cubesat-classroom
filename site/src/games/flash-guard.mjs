// Photosensitive safety (WCAG 2.3.1, three flashes or below): a game's full-screen colour wash
// may start at most three times a second, however fast events arrive (a player mashing keys,
// a burst of misses). Washes are also off when the player asks for reduced motion.

/** The shortest gap between two full-screen washes, in milliseconds (just over 1/3 s). */
export const FLASH_GAP_MS = 340;

/**
 * Returns `allow(now, reduced)`: true when a new wash may start at `now` (ms), and records it.
 * @returns {(now: number, reduced?: boolean) => boolean}
 */
export function flashGuard(gap = FLASH_GAP_MS) {
  let last = -Infinity;
  return (now, reduced = false) => {
    if (reduced || now - last < gap) return false;
    last = now;
    return true;
  };
}
