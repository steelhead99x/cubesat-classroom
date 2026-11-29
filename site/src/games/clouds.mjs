// Keep the full silhouette offscreen before it wraps, including when wind reverses.
export function driftCloud(x, speed, dt, left, right, margin) {
  const start = left - margin;
  const span = right + margin - start;
  const offset = x + speed * dt - start;
  return start + ((offset % span + span) % span);
}

export function drawCloud(ctx, x, y, size) {
  ctx.beginPath();
  for (const [dx, dy, rx, ry] of [[0, 0, 1.55, .46], [-.72, -.16, .73, .51], [.12, -.38, .82, .66], [.87, -.1, .65, .43]]) {
    const cx = x + dx * size, cy = y + dy * size;
    ctx.moveTo(cx + rx * size, cy);
    ctx.ellipse(cx, cy, rx * size, ry * size, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}
