import QRCode from 'qrcode';
import { inviteKey } from './room-crypto';

export function setupInvite(container: HTMLElement, url: URL) {
  const link = container.querySelector<HTMLInputElement>('[data-invite-link]')!;
  link.value = url.href;
  const canvas = container.querySelector<HTMLCanvasElement>('canvas')!;
  void QRCode.toCanvas(canvas, url.href, { width: 180, margin: 3 }).catch(() => { canvas.hidden = true; });
  container.querySelector<HTMLButtonElement>('[data-copy-invite]')!.onclick = async event => {
    try {
      await navigator.clipboard.writeText(link.value);
      (event.target as HTMLElement).textContent = 'Copied';
    } catch { link.select(); }
  };
}
export { inviteKey };
