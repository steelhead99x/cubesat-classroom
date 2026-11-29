/** Preserve browser shortcuts, text entry, and native keyboard activation. */
export function useGameShortcut(event: KeyboardEvent, game: HTMLElement): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (!game.contains(target)) {
    if (target !== document.body) return false;
    const bounds = game.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
  }
  if ((target instanceof HTMLElement && target.isContentEditable) || target.closest('input, textarea, select')) return false;
  const activatesControl = event.key === 'Enter' || event.key === ' ';
  return !(activatesControl && target.closest('button, a[href], summary, [role="button"]'));
}
