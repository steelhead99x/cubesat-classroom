/** Preserve browser shortcuts, text entry, and native keyboard activation. */
export function useGameShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  if (target.isContentEditable || target.closest('input, textarea, select')) return false;
  const activatesControl = event.key === 'Enter' || event.key === ' ';
  return !(activatesControl && target.closest('button, a[href], summary, [role="button"]'));
}
