// The local and online clients share these display helpers. Nothing here affects a turn.
export function playDisplay(root: HTMLElement) {
  const phase = root.querySelector<HTMLElement>('[data-turn-phase]')!;
  const last = root.querySelector<HTMLElement>('[data-last-shot]')!;
  const timer = root.querySelector<HTMLElement>('[data-turn-clock]')!;

  return {
    phase(text: string) {
      if (phase.textContent !== text) phase.textContent = text;
      phase.hidden = !text;
    },
    lastShot(text: string) {
      if (last.textContent !== text) last.textContent = text;
      last.hidden = !text;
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
