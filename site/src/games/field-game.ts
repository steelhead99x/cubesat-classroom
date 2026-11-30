import { FIELD_GAMES } from './field-games.mjs';
import { ClassRoom } from './hold-the-point/net';

const root = document.querySelector<HTMLElement>('[data-field]')!;
const game = FIELD_GAMES.find(g => g.id === root.dataset.field)!;
const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const prediction = get<HTMLFormElement>('[data-predict]');
const report = get<HTMLFormElement>('[data-report]');
const open = get<HTMLButtonElement>('[data-open]');
const join = get<HTMLButtonElement>('[data-join]');
const result = get('[data-result]');
const observed = report.querySelector<HTMLInputElement>('input[type=number]')!;
const clock = root.querySelector<HTMLButtonElement>('[data-clock]');
const measure = get('[data-measure]');
let timerStart: number | null = null;
if (clock) clock.onclick = () => {
  if (timerStart === null) {
    timerStart = performance.now();
    clock.textContent = 'Stop at touchdown';
  } else {
    observed.value = String(Math.round((performance.now() - timerStart) / 1000));
    timerStart = null;
    clock.textContent = 'Start descent timer';
  }
};
root.querySelector('[data-count]')?.addEventListener('click', () => {
  observed.value = String(Math.min(game.max, Number(observed.value) + 1));
});
let readingRevision = 0;
observed.addEventListener('input', () => { readingRevision++; });
root.querySelector<HTMLInputElement>('[data-csv]')?.addEventListener('change', async event => {
  const revision = ++readingRevision;
  const file = (event.currentTarget as HTMLInputElement).files?.[0];
  if (!file) return;
  const sampleRound = round;
  const sample = file.size <= 2_000_000 ? await file.text().catch(() => '') : '';
  if (revision !== readingRevision || sampleRound !== round || completed) return;
  const rows = sample.trim().split(/\r?\n/);
  const columns = rows.shift()?.split(',') ?? [];
  const last = rows.pop()?.split(',') ?? [];
  const pa = Number(last[columns.indexOf('pressure_pa')]);
  if (last[columns.indexOf('status')] === 'ok' && pa > 0 && pa <= 110000) {
    observed.value = String(Math.round(pa / 100));
    measure.textContent = 'Loaded the final recorded sample. Share it if it belongs to this round.';
  } else {
    observed.value = '';
    measure.textContent = 'Use a station CSV under 2 MB whose last sample is marked ok.';
  }
});
let round = '';
let observer = '';
let estimate: number | null = null;
let completed = false;
let observerAway = false;
const finishedRounds = new Set<string>();
let lastReading: number | null = null;
function begin(id: string, owner: string) {
  round = id;
  observer = owner;
  observerAway = false;
  completed = false;
  lastReading = null;
  estimate = null;
  prediction.reset();
  report.reset();
  measure.textContent = '';
  timerStart = null;
  if (clock) clock.textContent = 'Start descent timer';
  prediction.querySelector('button')!.disabled = false;
  report.hidden = owner !== 'local';
  open.disabled = true;
  result.textContent = 'Round open. Lock in your estimate.';
}
function finish(value: number) {
  completed = true;
  finishedRounds.add(round);
  report.hidden = true;
  open.disabled = false;
  prediction.querySelector('button')!.disabled = true;
  result.textContent = 'Observed: ' + value + ' ' + game.unit + '. ' + (estimate === null ? 'Round closed.' :
    'Your estimate: ' + estimate + '. ' + (Math.abs(estimate - value) <= game.tolerance ? 'Goal met!' : 'Try the next round.'));
}
const network = get('[data-network]');
const privateCrew = new URL(location.href).searchParams.has('crew');
const verifiedPeers = new Map<string, number>();
const peerTimeout = 10_000;
let peerNotice = 0;
function waitForPeers(rechecking = false) {
  network.textContent = rechecking ? 'Crew updates paused. Rechecking the connection…' : 'Relay connected. Waiting for a crew member.';
  window.clearTimeout(peerNotice);
  peerNotice = window.setTimeout(() => {
    network.textContent = privateCrew
      ? 'No crew member verified yet. Ask everyone to reload and open the same full invite link.'
      : 'No crew member has joined yet. Share the game page to invite someone.';
  }, 10_000);
}
function markObserverAway(id: string) {
  if (observer !== id || completed || observerAway) return;
  observerAway = true;
  open.disabled = false;
  result.textContent = 'Observer updates stopped. Your guess is saved. Keep waiting or open a new round.';
}
const room = new ClassRoom({
  status(status, detail) {
    window.clearTimeout(peerNotice);
    verifiedPeers.clear();
    if (status === 'live') waitForPeers();
    else network.textContent = detail || (status === 'connecting' ? 'Connecting to the relay…' : 'Relay disconnected. Try joining again.');
    join.disabled = status === 'live' || status === 'connecting';
  },
  station() {},
  event(id, note) {
    if (note.kind === 'presence') {
      const first = !verifiedPeers.size;
      verifiedPeers.set(id, performance.now());
      if (first) {
        window.clearTimeout(peerNotice);
        network.textContent = privateCrew ? 'Private crew member verified.' : 'Live crew member connected.';
      }
      return;
    }
    const [key, reading] = note.text.split('/');
    if (!/^[a-f0-9-]{36}$/.test(key)) return;
    if (note.kind === 'round' && id === observer && key === round && observerAway) {
      observerAway = false;
      open.disabled = true;
      result.textContent = estimate === null ? 'Round open. Lock in your estimate.' : 'Prediction locked. Waiting for the reading.';
    }
    if (note.kind === 'round' && key !== round && !finishedRounds.has(key) && (!round || completed || (observer === 'local' && id < room.player))) begin(key, id);
    if (note.kind !== 'reading' || !/^\d+$/.test(reading) || Number(reading) > game.max) return;
    if (!round) begin(key, id);
    if (observer === id && round === key && !completed) finish(Number(reading));
  },
  leave(id) {
    if (verifiedPeers.delete(id) && !verifiedPeers.size && room.status === 'live') waitForPeers();
    markObserverAway(id);
  },
}, '/api/games/moq-token', game.id);
join.onclick = () => { void room.start(); };
open.onclick = () => { begin(crypto.randomUUID(), 'local'); room.sendEvent({ kind: 'round', text: round }); };
function sendHeartbeat() {
  if (room.status !== 'live') return;
  const hadPeers = verifiedPeers.size > 0;
  const cutoff = performance.now() - peerTimeout;
  for (const [id, heardAt] of verifiedPeers) {
    if (heardAt >= cutoff) continue;
    verifiedPeers.delete(id);
    markObserverAway(id);
  }
  if (hadPeers && !verifiedPeers.size) waitForPeers(true);
  room.sendEvent({ kind: 'presence', text: 'ready' });
  if (observer !== 'local') return;
  if (completed && lastReading !== null) room.sendEvent({ kind: 'reading', text: round + '/' + lastReading });
  else room.sendEvent({ kind: 'round', text: round });
}
let heartbeat = window.setInterval(sendHeartbeat, 1500);
let restoreLive = false;
prediction.onsubmit = event => {
  event.preventDefault();
  if (!round || completed || estimate !== null) return;
  estimate = prediction.querySelector('input')!.valueAsNumber;
  prediction.querySelector('button')!.disabled = true;
  result.textContent = 'Locked at ' + estimate + ' ' + game.unit + '. Waiting for the reading.';
};
report.onsubmit = event => {
  event.preventDefault();
  if (completed || observer !== 'local') return;
  const value = observed.valueAsNumber;
  lastReading = value;
  room.sendEvent({ kind: 'reading', text: round + '/' + value });
  finish(value);
};
window.addEventListener('pagehide', () => {
  restoreLive = room.status === 'live' || room.status === 'connecting';
  window.clearInterval(heartbeat);
  room.stop();
  window.clearTimeout(peerNotice);
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  heartbeat = window.setInterval(sendHeartbeat, 1500);
  if (restoreLive) void room.start();
});
