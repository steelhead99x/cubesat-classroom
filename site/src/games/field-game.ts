import { FIELD_GAMES, FIELD_PRACTICE, latestPressure, pressureBytes } from './field-games.mjs';
import { ClassRoom } from './hold-the-point/net';
import { bindFieldAudio } from './field-audio';

const root = document.querySelector<HTMLElement>('[data-field]')!;
const { audio } = bindFieldAudio(root);
const game = FIELD_GAMES.find(g => g.id === root.dataset.field)!;
const sampleRounds = FIELD_PRACTICE[game.id as keyof typeof FIELD_PRACTICE];
const pressure = game.id === 'balloon-watch';
const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const prediction = get<HTMLFormElement>('[data-predict]');
const guess = prediction.querySelector('input')!;
const lock = prediction.querySelector('button')!;
const report = get<HTMLFormElement>('[data-report]');
const open = get<HTMLButtonElement>('[data-open]');
const practiceButton = get<HTMLButtonElement>('[data-practice]');
const join = get<HTMLButtonElement>('[data-join]');
const reveal = get<HTMLButtonElement>('[data-reveal]');
const result = get('[data-result]');
const resultValues = get('[data-result-values]');
const observed = report.querySelector<HTMLInputElement>('input[type=number]')!;
const measure = get('[data-measure]');
const sampleBoard = get('[data-practice-board]');
const counterBoard = root.querySelector<HTMLElement>('[data-counter-board]');
const roundKind = get('[data-round-kind]');
const network = get('[data-network]');
const privateCrew = new URL(location.href).searchParams.has('crew');
const verifiedPeers = new Map<string, number>();
const peerTimeout = 10_000;

type Sample = (typeof sampleRounds)[number];
let sample: Sample | null = null;
let practiceIndex = 0;
let round = '';
let observer = '';
let estimate: number | null = null;
let completed = false;
let observerAway = false;
const finishedRounds = new Set<string>();
let lastReading: number | null = null;
let peerNotice = 0;
let fileLoad = 0;

const unit = () => sample && !pressure ? 'counters' : game.unit;
const withUnit = (value: number) => `${value} ${!pressure && value === 1 ? unit().slice(0, -1) : unit()}`;
const validObservation = (value: number) => Number.isInteger(value) && value >= 0 && value <= game.max;
const localPractice = () => observer === 'practice' && !completed;
const networkBusy = () => room.status === 'live' || room.status === 'connecting';

function setStep(step: string) {
  for (const item of root.querySelectorAll<HTMLElement>('[data-step]')) {
    if (item.dataset.step === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  }
}

function plotPressure(values: number[]) {
  const line = root.querySelector<SVGPolylineElement>('[data-trend]');
  if (!line) return;
  const first = values[0];
  const span = Math.max(14, ...values.map(value => Math.abs(value - first)));
  const points = values.map((value, index) => {
    const y = 29 - 24 * (value - first) / span;
    return `${50 + index * 100},${y}`;
  });
  get('[data-trend-scale]').textContent = `Grid lines (hPa), top to bottom: ${first + span}, ${first}, ${first - span}.`;
  line.setAttribute('points', points.join(' '));
}

function showCounters(count: number) {
  if (!counterBoard) return;
  counterBoard.hidden = false;
  counterBoard.replaceChildren(...Array.from({ length: count }, () => document.createElement('i')));
}

const addCount = root.querySelector<HTMLButtonElement>('[data-count]');
const undoCount = root.querySelector<HTMLButtonElement>('[data-undo-count]');
function updateCount() {
  if (addCount) addCount.disabled = observed.valueAsNumber >= game.max;
  if (undoCount) undoCount.disabled = !(observed.valueAsNumber > 0);
}
function adjustCount(by: number) {
  const current = observed.valueAsNumber || 0;
  const next = Math.max(0, Math.min(game.max, current + by));
  if (next === current) return;
  observed.value = String(next);
  updateCount();
  audio.unlock();
  audio.tone(by > 0 ? 680 : 390, 0.055, 'triangle', 0.03);
}
addCount?.addEventListener('click', () => adjustCount(1));
undoCount?.addEventListener('click', () => adjustCount(-1));
observed.addEventListener('input', () => { fileLoad++; updateCount(); });

root.querySelector<HTMLInputElement>('[data-csv]')?.addEventListener('change', async event => {
  const pending = ++fileLoad;
  const file = (event.currentTarget as HTMLInputElement).files?.[0];
  if (!file) return;
  audio.unlock();
  const sampleRound = round;
  const value = await (file.size <= pressureBytes ? file.text().then(latestPressure).catch(() => null) : null);
  if (pending !== fileLoad || sampleRound !== round || completed) return;
  if (value === null) {
    measure.textContent = 'Could not load a reading. Use a station CSV under 2 MB with a final sample marked ok.';
    audio.tone(310, 0.16, 'triangle', 0.035, 0, 225);
    return;
  }
  observed.value = String(value);
  measure.textContent = `Loaded ${withUnit(value)} from the final sample. Share it if it belongs to this round.`;
  audio.tone(600, 0.15, 'sine', 0.04, 0, 800);
});

function soundRoundOpen() {
  audio.unlock();
  audio.stop();
  if (pressure) audio.tone(360, 0.21, 'sine', 0.04, 0, 620);
  else {
    audio.tone(460, 0.075, 'triangle', 0.03);
    audio.tone(690, 0.075, 'triangle', 0.035, 0.08);
  }
}

function begin(id: string, owner: string, practice: Sample | null = null) {
  round = id;
  observer = owner;
  observerAway = false;
  completed = false;
  sample = practice;
  lastReading = null;
  estimate = null;
  prediction.reset();
  report.reset();
  measure.textContent = '';
  lock.disabled = false;
  guess.disabled = false;
  report.hidden = owner !== 'local';
  open.disabled = owner !== 'practice';
  join.disabled = localPractice() || networkBusy();
  practiceButton.disabled = networkBusy() || localPractice();
  resultValues.hidden = true;
  updateCount();
  roundKind.textContent = practice ? 'Desk round · sample data only' : 'Field round · use the observer’s reading';
  get('[data-guess-unit]').textContent = unit();
  sampleBoard.hidden = !practice;
  reveal.disabled = true;
  get('[data-observer-title]').textContent = practice ? (pressure ? 'Pressure log' : 'Counter board') : 'Field observer';
  get('[data-observer-note]').textContent = practice
    ? (pressure ? 'Use the last two samples to predict the next minute.' : 'Use the first two counts to predict the next count.')
    : owner === 'local' ? 'Enter your observation after the crew has guessed.' : 'The observer will share the reading here.';
  if (practice) {
    get('[data-sample-first]').textContent = pressure ? withUnit(practice.preview[0]) : String(practice.preview[0]);
    get('[data-sample-second]').textContent = pressure ? withUnit(practice.preview[1]) : String(practice.preview[1]);
    get('[data-sample-next]').textContent = '—';
    const change = practice.preview[1] - practice.preview[0];
    get('[data-sample-change]').textContent = change === 0 ? 'The first two values match.'
      : `The second value is ${withUnit(Math.abs(change))} ${change > 0 ? 'higher' : 'lower'}.`;
    if (pressure) plotPressure(practice.preview);
    else showCounters(practice.preview[1]);
  }
  setStep('predict');
  result.textContent = 'Round open. Lock in your estimate.';
}

function finish(value: number) {
  completed = true;
  if (observer !== 'practice') finishedRounds.add(round);
  report.hidden = true;
  open.disabled = false;
  lock.disabled = true;
  guess.disabled = true;
  reveal.disabled = true;
  join.disabled = networkBusy();
  practiceButton.disabled = networkBusy();
  setStep('compare');
  const difference = estimate === null ? null : Math.abs(estimate - value);
  if (sample) {
    get('[data-sample-next]').textContent = pressure ? withUnit(value) : String(value);
    if (pressure) plotPressure([...sample.preview, value]);
    else showCounters(value);
  }
  get('[data-predicted]').textContent = estimate === null ? '—' : withUnit(estimate);
  get('[data-observed]').textContent = withUnit(value);
  get('[data-difference]').textContent = difference === null ? '—' : withUnit(difference);
  resultValues.hidden = false;
  result.textContent = difference === null ? 'Round closed.'
    : difference === 0 ? 'Exact match.'
    : difference <= game.tolerance ? `Within ${withUnit(game.tolerance)}. Goal met!`
    : `Off by ${withUnit(difference)}. Try another round.`;
  if (observer === 'practice') get('[data-observer-note]').textContent = 'Sample revealed. Compare it with your prediction.';
  if (difference === null) {
    if (observer === 'local') audio.tone(580, 0.10, 'sine', 0.03);
    return;
  }
  audio.stop();
  if (difference <= game.tolerance) {
    audio.tone(523, 0.1, 'sine', 0.04);
    audio.tone(784, 0.14, 'sine', 0.04, 0.09);
    if (difference === 0) audio.tone(1047, 0.17, 'sine', 0.04, 0.21);
  } else {
    audio.tone(440, 0.1, 'triangle', 0.035);
    audio.tone(330, 0.15, 'triangle', 0.035, 0.09);
  }
}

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
    join.disabled = localPractice() || status === 'live' || status === 'connecting';
    practiceButton.disabled = localPractice() || status === 'live' || status === 'connecting';
  },
  station() {},
  event(id, note) {
    if (localPractice()) return;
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
    if (note.kind !== 'reading' || !/^\d+$/.test(reading) || !validObservation(Number(reading))) return;
    if (!round) begin(key, id);
    if (observer === id && round === key && !completed) finish(Number(reading));
  },
  leave(id) {
    if (verifiedPeers.delete(id) && !verifiedPeers.size && room.status === 'live') waitForPeers();
    markObserverAway(id);
  },
}, '/api/games/moq-token', game.id);

if (privateCrew) get<HTMLDetailsElement>('[data-crew-panel]').open = true;
join.onclick = () => { if (!localPractice()) void room.start(); };
open.onclick = () => { begin(crypto.randomUUID(), 'local'); soundRoundOpen(); room.sendEvent({ kind: 'round', text: round }); };
practiceButton.onclick = () => {
  if (networkBusy() || localPractice()) return;
  begin(crypto.randomUUID(), 'practice', sampleRounds[practiceIndex % sampleRounds.length]);
  soundRoundOpen();
  practiceIndex++;
};
reveal.onclick = () => {
  if (!sample || !localPractice() || estimate === null) return;
  audio.unlock();
  finish(sample.reading);
};

function sendHeartbeat() {
  if (room.status !== 'live') return;
  const hadPeers = verifiedPeers.size;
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
  if (!round || completed || estimate !== null || !validObservation(guess.valueAsNumber)) return;
  estimate = guess.valueAsNumber;
  lock.disabled = true;
  guess.disabled = true;
  audio.unlock();
  audio.tone(600, 0.12, 'sine', 0.04, 0, 790);
  setStep('compare');
  if (sample) {
    reveal.disabled = false;
    result.textContent = `Locked at ${withUnit(estimate)}. Reveal the ${pressure ? 'sample' : 'final count'} to compare.`;
  } else result.textContent = `Locked at ${withUnit(estimate)}. Waiting for the reading.`;
};
report.onsubmit = event => {
  event.preventDefault();
  if (completed || observer !== 'local' || !validObservation(observed.valueAsNumber)) return;
  const value = observed.valueAsNumber;
  lastReading = value;
  audio.unlock();
  room.sendEvent({ kind: 'reading', text: round + '/' + value });
  finish(value);
};
window.addEventListener('pagehide', () => {
  restoreLive = networkBusy();
  window.clearInterval(heartbeat);
  room.stop();
  window.clearTimeout(peerNotice);
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  heartbeat = window.setInterval(sendHeartbeat, 1500);
  if (restoreLive) void room.start();
});
