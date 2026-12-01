import { aimPreview, targetPosition } from './logic.mjs';

const MAX_CANVAS_PIXELS = 3_000_000;
const MAX_CANVAS_EDGE = 4096;

/** Keep the full-screen backing stores within a fixed pixel budget on high-DPI devices. */
export function canvasSurface(width, height, pixelRatio) {
  const dpr = Math.min(pixelRatio, 3, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)), MAX_CANVAS_EDGE / Math.max(width, height));
  return { dpr, width: Math.max(1, Math.floor(width * dpr)), height: Math.max(1, Math.floor(height * dpr)) };
}

export function sameTerrain(a, b) {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < b.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** The guide depends on the last shot, turn, and aim, never on frame or relay arrival time. */
export function makeAimGuide() {
  let previous;
  return match => {
    const { field, turn, log } = match;
    const { x, y, angle, power } = field.units[turn];
    const sameField = previous?.field === field && previous.lastShot === log.length
      && previous.wind === field.wind && previous.targetTime === field.targetTime;
    if (sameField && previous.turn === turn && previous.x === x && previous.y === y
      && previous.angle === angle && previous.power === power) return previous.guide;
    const guide = {
      preview: aimPreview(match, 40),
      targetPreview: sameField ? previous.guide.targetPreview : Array.from({ length: 9 }, (_, i) => targetPosition(field, i / 4)),
    };
    previous = { field, lastShot: log.length, wind: field.wind, targetTime: field.targetTime, turn, x, y, angle, power, guide };
    return guide;
  };
}
