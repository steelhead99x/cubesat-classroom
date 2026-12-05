// Press-and-hold input for the Hold the Point stage.
//
// Pointer capture sits on the persistent <svg>, never on a child: the stage is
// redrawn every frame, and a captured child that is replaced loses the capture
// and with it the pointerup, which used to leave the torque on. Any way the
// hold can end (pointerup, pointercancel, lostpointercapture, window blur or
// the tab going hidden) calls onRelease, which zeroes the torque.

export const RELEASE_EVENTS = ['pointerup', 'pointercancel', 'lostpointercapture'];

/**
 * @param {EventTarget & { setPointerCapture?: (id: number) => void, releasePointerCapture?: (id: number) => void, hasPointerCapture?: (id: number) => boolean }} stage
 * @param {EventTarget} win  window (blur) — and, if it has one, its document (visibilitychange)
 * @param {{ onHold: (ev: any) => void, onRelease: () => void, canHold?: () => boolean, doc?: EventTarget & { visibilityState?: string } }} handlers
 */
export function bindStageHold(stage, win, { onHold, onRelease, canHold, doc }) {
  let holding = false;
  let pointerId = null;
  const release = () => {
    const id = pointerId;
    holding = false;
    pointerId = null;
    if (id != null) {
      try { if (stage.hasPointerCapture?.(id)) stage.releasePointerCapture?.(id); } catch { /* already gone */ }
    }
    onRelease();
  };
  stage.addEventListener('pointerdown', (ev) => {
    if (holding || canHold?.() === false || ev.isPrimary === false || (ev.button != null && ev.button !== 0)) return;
    ev.preventDefault?.();
    holding = true;
    pointerId = ev.pointerId;
    try { stage.setPointerCapture?.(ev.pointerId); } catch { /* pointer already gone */ }
    onHold(ev);
  });
  stage.addEventListener('pointermove', (ev) => { if (holding && ev.pointerId === pointerId) onHold(ev); });
  for (const type of RELEASE_EVENTS) {
    stage.addEventListener(type, (ev) => { if (holding && ev.pointerId === pointerId) release(); });
  }
  win.addEventListener('blur', release);
  doc?.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') release(); });
  return { get holding() { return holding; }, release };
}
