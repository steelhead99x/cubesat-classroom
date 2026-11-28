// Make the Link: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';

type Game = ReturnType<typeof G.createGame>;

const root = document.querySelector<HTMLElement>('[data-mtl]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'make-the-link:best';
  const howtoKey = 'make-the-link:how-to-seen';
  const best: Record<string, number> = (() => {
    const out: Record<string, number> = {};
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(bestKey) ?? '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const l of G.LEVELS) {
          const v = (raw as Record<string, unknown>)[l.id];
          if (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3) out[l.id] = v as number;
        }
      }
    } catch { /* private mode or bad JSON */ }
    return out;
  })();

  let levelIndex = 0;
  let game: Game | null = null;
  let running = false;
  let paused = false;
  let helpOpen = false;
  let afterHelp: string | null = null;
  let last = performance.now();
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];

  function announce(text: string) { statusLine.textContent = text; }
  function unlocked(i: number) {
    if (i === 0) return true;
    return (best[G.LEVELS[i - 1].id] ?? 0) >= 1;
  }
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0;
      const lock = !unlocked(i);
      b.disabled = lock;
      b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : '★'.repeat(s) + '☆'.repeat(3 - s);
      b.setAttribute('aria-label', `Level ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
    });
  }
  function seenHowto() { try { return localStorage.getItem(howtoKey) === '1'; } catch { return false; } }
  function markHowto() { try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ } }
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false;
    overlay.innerHTML = html;
  }
  function helpCard() {
    const steps = STEPS.map((s, i) =>
      `<li><span class="pic">${icon(s.pic, 22)}</span><strong>${i + 1}. ${s.title}</strong><span>${s.text}</span></li>`
    ).join('');
    return `<div class="card"><h3>How to play</h3><ul class="steps">${steps}</ul><div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  }
  function idleCard() {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">
      ${patch('link', 'Make the Link')}
      <h3>${level.name}</h3>
      <p class="goal">${level.summary}</p>
      <p>A 437 MHz desk-model pass. Range, power, antenna gain and bitrate decide whether the link closes.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button>
      <button type="button" data-act="help">How to play</button></div>
    </div>`;
  }
  function pauseCard() {
    return `<div class="card"><h3>Paused</h3><p>The pass is on hold. Your power, rate and antenna stay as they are.</p>
      <div class="row"><button type="button" class="go" data-act="resume">Resume</button>
      <button type="button" data-act="restart">Start again</button></div></div>`;
  }
  function endCard(g: Game) {
    const s = G.starsFor(g);
    const next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card">
      <h3>${g.won ? 'Pass complete' : 'Pass over'}</h3>
      ${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}
      <p>${g.message}</p>
      <div class="row">
        <button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button>
        <button type="button" data-act="help">How to play</button>
      </div>
    </div>`;
  }
  function showIdle() {
    running = false; paused = false; helpOpen = false; game = null;
    setOverlay(seenHowto() ? idleCard() : helpCard());
    if (!seenHowto()) helpOpen = true;
    paintHud(); draw();
  }
  function start() {
    markHowto(); helpOpen = false; paused = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    running = true; last = performance.now();
    setOverlay(null);
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud(); draw();
  }
  function pause() {
    if (!running || !game || game.ended) return;
    paused = true; setOverlay(pauseCard()); announce('Paused.');
  }
  function resume() {
    if (!game || game.ended) return;
    paused = false; last = performance.now(); setOverlay(null); announce('Resumed.');
  }
  function openHelp() {
    afterHelp = overlay.hidden ? null : overlay.innerHTML;
    helpOpen = true;
    if (running && game && !game.ended) paused = true;
    setOverlay(helpCard());
  }
  function closeHelp() {
    helpOpen = false; markHowto();
    if (afterHelp) { setOverlay(afterHelp); afterHelp = null; return; }
    if (!game) { setOverlay(idleCard()); return; }
    if (game.ended) { setOverlay(endCard(game)); return; }
    resume();
  }
  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    if (s > (best[g.level.id] ?? 0)) {
      best[g.level.id] = s;
      try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ }
    }
    paintLevels();
  }

  function fmt(n: number, digits = 1) {
    return (Math.round(n * 10 ** digits) / 10 ** digits).toFixed(digits);
  }

  function paintHud() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    $('[data-range]').textContent = g ? `${Math.round(g.rangeKm)} km` : '—';
    $('[data-pr]').textContent = g ? `${fmt(g.prDbm, 1)} dBm` : '—';
    $('[data-snr]').textContent = g ? `${fmt(g.snrDb, 1)} dB` : '—';
    $('[data-packets]').textContent = g ? `${g.packets}/${level.packets}` : `0/${level.packets}`;
    $('[data-link]').textContent = !g ? '—' : g.linked ? 'Closed' : 'Open';
    $('[data-now]').textContent = g && !g.ended
      ? (g.linked
        ? 'The link is closed. Packets are arriving.'
        : 'The link is open. Try more power, a slower rate, or a better antenna.')
      : level.summary;
    const bar = $('[data-snr-bar]');
    const need = G.RATES[(g?.rate ?? 9600)].requiredSnr;
    const frac = g ? Math.max(0, Math.min(1, (g.snrDb + 5) / (need + 15))) : 0;
    bar.style.width = `${Math.round(frac * 100)}%`;
    bar.classList.toggle('ok', !!(g && g.linked));
    for (const [sel, key, value] of [
      ['[data-power]', 'power', g?.power ?? 20],
      ['[data-rate]', 'rate', g?.rate ?? 9600],
      ['[data-antenna]', 'antenna', g?.antenna ?? level.antenna],
    ] as const) {
      root.querySelectorAll<HTMLButtonElement>(sel).forEach(btn => {
        const raw = btn.getAttribute('data-power') ?? btn.getAttribute('data-rate') ?? btn.getAttribute('data-antenna');
        const pressed = key === 'antenna' ? raw === String(value) : Number(raw) === Number(value);
        btn.setAttribute('aria-pressed', String(pressed));
        if (key === 'antenna') btn.disabled = level.antennaLocked && !pressed;
      });
    }
    const pauseBtn = $('[data-pause]') as HTMLButtonElement;
    pauseBtn.textContent = running && !paused && g && !g.ended ? 'Pause' : 'Start';
    publish();

  }

  function draw() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const phase = g?.phase ?? 0;
    const linked = !!g?.linked;
    const x = 40 + phase * 560;
    const lift = 1 - (2 * phase - 1) ** 2;
    const y = 290 - 170 * lift;
    const beam = linked ? '#76e7a2' : '#3a4a8a';
    const satFill = linked ? '#fff' : '#9aa6d4';
    const dash = linked || reduced.matches ? '' : 'stroke-dasharray="6 8"';
    svg.innerHTML = `
      <rect width="640" height="400" fill="#070b28"/>
      <path d="M20 300 Q320 80 620 300" fill="none" stroke="#1d2a6b" stroke-width="3"/>
      <ellipse cx="320" cy="400" rx="280" ry="90" fill="#1d2a6b"/>
      <path d="M20 300h600" stroke="#ea0303" stroke-width="2"/>
      <path d="M236 296a94 94 0 0 1 168 0m-147 11a70 70 0 0 1 126 0" fill="none" stroke="#6587a8" stroke-dasharray="3 7"/>
      <line x1="320" y1="338" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${beam}" stroke-width="${linked ? 4 : 2}" ${dash}/>
      <g transform="translate(320 338)">
        <path d="M-22 8a28 16 0 0 1 44-10" fill="#fff"/>
        <path d="M8 -6l10-12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-25 + phase * 50).toFixed(1)})">
        <rect x="-10" y="-8" width="20" height="16" rx="2" fill="${satFill}"/>
        <rect x="-22" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="12" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
      </g>
      <text x="24" y="36" fill="#a4c9ff" font-size="13" font-family="IBM Plex Mono, ui-monospace, monospace">${g ? Math.round(g.rangeKm) + ' km  ·  ' + fmt(g.snrDb, 1) + ' dB SNR' : level.summary}</text>
    `;
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      G.step(game, {}, dt);
      if (game.ended) {
        running = false;
        recordStars(game);
        setOverlay(endCard(game));
        announce(game.message);
      }
      paintHud();
      draw();
    }
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => {
    if (!unlocked(i)) return;
    levelIndex = i; showIdle(); paintLevels();
  }));
  $('[data-pause]').addEventListener('click', () => {
    if (!game || game.ended || !running) start();
    else if (paused) resume();
    else pause();
  });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  root.querySelectorAll<HTMLButtonElement>('[data-power]').forEach(btn => btn.addEventListener('click', () => {
    if (!game || game.ended) return;
    G.setPower(game, Number(btn.getAttribute('data-power')));
    paintHud();
  }));
  root.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach(btn => btn.addEventListener('click', () => {
    if (!game || game.ended) return;
    G.setRate(game, Number(btn.getAttribute('data-rate')));
    paintHud();
  }));
  root.querySelectorAll<HTMLButtonElement>('[data-antenna]').forEach(btn => btn.addEventListener('click', () => {
    if (!game || game.ended) return;
    G.setAntenna(game, btn.getAttribute('data-antenna') ?? '');
    paintHud();
  }));
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start') start();
    else if (act === 'restart') start();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') {
      if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1;
      paintLevels(); showIdle(); start();
    }
  });
  window.addEventListener('keydown', ev => {
    if (ev.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
    const key = ev.key;
    if (key === 'Enter') {
      ev.preventDefault();
      if (helpOpen) closeHelp();
      else if (!game || game.ended || !running) start();
      else if (paused) resume();
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      ev.preventDefault();
      if (helpOpen) closeHelp();
      else if (paused) resume();
      else pause();
    } else if (key === '?' || key === 'h' || key === 'H') {
      ev.preventDefault();
      helpOpen ? closeHelp() : openHelp();
    } else if (game && !game.ended) {
      if (key === '1') { G.setPower(game, 10); paintHud(); }
      else if (key === '2') { G.setPower(game, 20); paintHud(); }
      else if (key === '3') { G.setPower(game, 30); paintHud(); }
      else if (key === '4') { G.setRate(game, 1200); paintHud(); }
      else if (key === '5') { G.setRate(game, 9600); paintHud(); }
      else if (key === '6') { G.setRate(game, 50000); paintHud(); }
      else if (key === '7') { G.setAntenna(game, 'dipole'); paintHud(); }
      else if (key === '8') { G.setAntenna(game, 'yagi'); paintHud(); }
      else if (key === '9') { G.setAntenna(game, 'dish'); paintHud(); }
    }
  });

  // ---- The class room over MoQ ----
  type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
  type StationState = import('./net').StationState;
  let mode: 'missions' | 'live' = 'missions';
  let classroom: { status: ClassStatus; callsign: string; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;
  const classStatus = root.querySelector<HTMLElement>('[data-class-status]');
  const peers = new Map<string, StationState>();
  const feed: string[] = [];
  function snapshot() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    return {
      level: level.id ?? level.name,
      rangeKm: g ? g.rangeKm : level.farKm,
      power: g ? g.power : 20,
      rate: g ? g.rate : 9600,
      antenna: String(g ? g.antenna : level.antenna),
      prDbm: g ? g.prDbm : 0,
      snrDb: g ? g.snrDb : 0,
      linked: !!(g && g.linked),
      packets: g ? g.packets : 0,
    };
  }
  function publish(force = false) {
    if (mode !== 'live' || !classroom) return;
    classroom.sendStation(snapshot(), force);
    paintClassBoard();
  }
  let nextBoardPaint = 0;
  let boardTimer = 0;
  function paintClassBoard() {
    if (boardTimer) return;
    boardTimer = window.setTimeout(renderClassBoard, Math.max(0, nextBoardPaint - performance.now()));
  }
  function renderClassBoard() {
    boardTimer = 0;
    nextBoardPaint = performance.now() + 200;
    const board = root.querySelector('[data-class-board]');
    const total = root.querySelector('[data-class-total]');
    const feedEl = root.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => s.level === local.level);
    const first = crew.filter(s => s.linked && s.rate < 9600);
    const second = crew.filter(s => s.linked && s.rate === 9600);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = root.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Team goal met!' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
      : 'Join the live class to try the team goal.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: ${s.linked ? 'link closed' : 'no link'} · ${s.packets} packets · ${s.rangeKm.toFixed(0)} km`;
        return li;
      }));
    }
    if (feedEl) feedEl.replaceChildren(...feed.map(t => Object.assign(document.createElement('li'), { textContent: t })));
  }
  async function joinClass() {
    peers.clear(); feed.length = 0; paintClassBoard();
    if (classStatus) classStatus.textContent = 'Connecting to the MoQ relay…';
    const { ClassRoom } = await import('./net').catch(() => ({ ClassRoom: null }));
    if (mode !== 'live') return;
    if (!ClassRoom) {
      if (classStatus) classStatus.textContent = 'The class room could not load. You can still play on this computer.';
      root.dataset.sky = 'offline';
      return;
    }
    classroom ??= new ClassRoom({
      status: (s: ClassStatus, detail?: string) => {
        if (mode !== 'live' && s !== 'off') return;
        const text: Record<ClassStatus, string> = {
          off: 'Not connected.',
          connecting: 'Connecting to the MoQ relay…',
          live: `Live over MoQ as ${classroom?.callsign}. Other stations appear in the class list.`,
          offline: `${detail ?? 'The class room is offline.'} You can still play on this computer.`,
        };
        if (classStatus) classStatus.textContent = text[s];
        root.dataset.sky = s;
        if (s === 'live') publish(true);
        paintClassBoard();
      },
      station: (id: string, state: StationState) => { peers.set(id, state); paintClassBoard(); },
      event: (_id: string, note: { kind: string; text: string }) => {
        feed.unshift(`${note.kind}: ${note.text}`);
        if (feed.length > 8) feed.pop();
        paintClassBoard();
      },
      leave: (id: string) => { peers.delete(id); paintClassBoard(); },
    });
    if (classroom.status === 'off' || classroom.status === 'offline') void classroom.start();
  }
  function leaveClass() {
    classroom?.stop();
    classroom = null;
    peers.clear();
    feed.length = 0;
    paintClassBoard();
    if (classStatus) classStatus.textContent = 'Not connected.';
    root.dataset.sky = 'off';
  }
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    const next = btn.dataset.mode === 'live' ? 'live' : 'missions';
    if (next === mode) return;
    mode = next;
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)));
    const live = root.querySelector<HTMLElement>('[data-live]');
    const panel = root.querySelector<HTMLElement>('[data-class-panel]');
    if (live) live.hidden = mode !== 'live';
    if (panel) panel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintLevels();
  showIdle();
  requestAnimationFrame(tick);
}
