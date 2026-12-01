export const BASE_MHZ = 437.500;
export const PACKET_COUNT = 12;
export const REQUIRED_PACKETS = 8;
export const WINDOW_MS = 3000;
export const TUNE_LIMIT_KHZ = 12;
export const LOCK_RANGE_KHZ = 1.25;

// A circular 500 km orbit passing overhead. Neglect Earth's rotation and map one
// real pass onto 12 time windows. The display samples each window at its centre.
export function radioWindow(index) {
  const earthKm = 6371;
  const orbitalKm = earthKm + 500;
  const orbitalRadiansPerSec = Math.sqrt(398600 / orbitalKm ** 3);
  const angle = ((index + 0.5) / PACKET_COUNT - 0.5) * 0.62;
  const horizontal = orbitalKm * Math.sin(angle);
  const vertical = orbitalKm * Math.cos(angle) - earthKm;
  const rangeKm = Math.hypot(horizontal, vertical);
  const radialKmPerSec = earthKm * orbitalKm * Math.sin(angle) * orbitalRadiansPerSec / rangeKm;
  return {
    elevation: Math.atan2(vertical, Math.abs(horizontal)) * 180 / Math.PI,
    offsetKHz: -BASE_MHZ * 1000 * radialKmPerSec / 299792.458,
    rangeKm,
  };
}

export function canDecode(window, tuningKHz) {
  return Math.abs(window.offsetKHz - tuningKHz) <= LOCK_RANGE_KHZ;
}
