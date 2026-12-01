import { CHECKOUT_TOTAL } from './logic.mjs';

// The local and online clients use the same tolerance for the arcade release meter.
export const centeredRelease = (position: number) => Math.abs(position) <= 0.16;
export const pointsLeft = (score: number) => CHECKOUT_TOTAL - score;

export function checkoutSummary(
  hit: { points: number; label: string; bust?: boolean },
  shooter: { name: string; score: number },
  opponent?: string,
) {
  const left = pointsLeft(shooter.score);
  if (!hit.points) return `No score. ${shooter.name} has ${left} left.`;
  if (hit.bust) return `Bust! ${hit.points} was too many. ${shooter.name} stays on ${left}.`;
  if (left === 0) return `Checkout! ${shooter.name} reached exactly zero.`;
  const scoredOn = opponent ? ` on ${opponent}` : '';
  return `${hit.label}${scoredOn} · ${hit.points} scored. ${shooter.name} has ${left} left.`;
}

export function playDisplay(root: HTMLElement) {
  const phase = root.querySelector<HTMLElement>('[data-turn-phase]')!;
  const last = root.querySelector<HTMLElement>('[data-last-shot]')!;
  const lastPanel = root.querySelector<HTMLElement>('[data-last-shot-panel]')!;
  const timer = root.querySelector<HTMLElement>('[data-turn-clock]')!;
  const board = root.querySelector<HTMLOListElement>('[data-board]')!;
  const steps = root.querySelector<HTMLOListElement>('[data-shot-steps]')!;
  const legend = root.querySelector<HTMLElement>('[data-target-legend]')!;
  const controls = root.querySelector<HTMLElement>('[data-controls]')!;
  const lift = root.querySelector<HTMLElement>('[data-lift]')!;
  const climb = root.querySelector<HTMLProgressElement>('[data-lift-progress]')!;
  const meter = root.querySelector<HTMLElement>('[data-accuracy]')!;
  const marker = root.querySelector<HTMLElement>('[data-accuracy-marker]')!;
  const timing = root.querySelector<HTMLElement>('[data-timing-label]')!;
  let previousBoard = '';

  return {
    phase(text: string) {
      if (phase.textContent !== text) phase.textContent = text;
      phase.hidden = !text;
    },
    lastShot(text: string) {
      if (last.textContent !== text) last.textContent = text;
      lastPanel.hidden = !text;
    },
    players(html: string) {
      if (html === previousBoard) return;
      previousBoard = html;
      board.innerHTML = html;
      const current = board.querySelector('[aria-current="true"]');
      if (!current) return;
      const viewport = board.getBoundingClientRect();
      const card = current.getBoundingClientRect();
      if (card.left < viewport.left) board.scrollLeft += card.left - viewport.left;
      else if (card.right > viewport.right) board.scrollLeft += card.right - viewport.right;
    },
    shotStep(step?: 0 | 1 | 2) {
      steps.hidden = step === undefined;
      legend.hidden = step === undefined;
      if (step === undefined) return;
      for (const [index, el] of Array.from(steps.children).entries()) {
        if (index === step) el.setAttribute('aria-current', 'step');
        else el.removeAttribute('aria-current');
      }
    },
    release(position: number | undefined, ascent: number | undefined) {
      lift.hidden = ascent === undefined;
      if (ascent !== undefined) climb.value = ascent;
      meter.hidden = position === undefined;
      const centered = position !== undefined && centeredRelease(position);
      const state = String(centered);
      if (controls.dataset.centered !== state) controls.dataset.centered = state;
      if (position === undefined) return;
      marker.style.left = `${50 + 50 * position}%`;
      const hint = centered ? 'Release now' : 'Wait for center';
      if (timing.textContent !== hint) timing.textContent = hint;
    },
    timer(remainingMs: number | undefined, turnMs: number) {
      timer.hidden = remainingMs === undefined;
      if (remainingMs === undefined) return;
      const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
      const text = `${seconds} s`;
      if (timer.textContent !== text) timer.textContent = text;
      const percentage = `${Math.min(100, Math.max(0, remainingMs / turnMs * 100)).toFixed(0)}%`;
      if (timer.style.getPropertyValue('--time-left') !== percentage) timer.style.setProperty('--time-left', percentage);
      timer.classList.toggle('low', seconds <= 5);
    },
  };
}
