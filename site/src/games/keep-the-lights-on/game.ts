// Keep the Lights On: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';

type Game = ReturnType<typeof G.createGame>;

const root = document.querySelector<HTMLElement>('[data-ktlo]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'keep-the-lights-on:best';
  const howtoKey = 'keep-the-lights-on:how-to-seen';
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

  function announce(text: string) {
    statusLine.textContent = text;
  }

  function unlocked(i: number) {
    if (i === 0) return true;
    const prev = G.LEVELS[i - 1];
    return (best[prev.id] ?? 0) >= 1;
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

  function seenHowto() {
    try { return localStorage.getItem(howtoKey) === '1'; } catch { return false; }
  }
  function markHowto() {
    try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ }
  }

  function setOverlay(html: string | null) {
    if (!html) {
      overlay.innerHTML = '';
      overlay.hidden = true;
      return;
    }
    overlay.hidden = false;
    overlay.innerHTML = html;
  }

  function helpCard() {
    const steps = STEPS.map((s, i) =>
      `<li><span class="pic">${icon(s.pic, 22)}</span><strong>${i + 1}. ${s.title}</strong><span>${s.text}</span></li>`
    ).join('');
    return `<div class="card">
      <h3>How to play</h3>
      <ul class="steps">${steps}</ul>
      <div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div>
    </div>`;
  }

  function idleCard() {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">
      ${patch('power', 'Keep the Lights On')}
      <h3>${level.name}</h3>
      <p class="goal">${level.summary}</p>
      <p>One 90-minute orbit plays in ${G.GAME_ORBIT_S} seconds. Charge only in sunlight. Stay above the 20% safe-mode floor.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button>
      <button type="button" data-act="help">How to play</button></div>
    </div>`;
  }

  function pauseCard() {
    return `<div class="card">
      <h3>Paused</h3>
      <p>The orbit is on hold. Your battery and loads stay as they are.</p>
      <div class="row"><button type="button" class="go" data-act="resume">Resume</button>
      <button type="button" data-act="restart">Start again</button></div>
    </div>`;
  }

  function endCard(g: Game) {
    const s = G.starsFor(g);
    const next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card">
      <h3>${g.won ? 'Orbit complete' : 'Run over'}</h3>
      ${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}
      <p>${g.message}</p>
      <div class="row">
        <button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button>
        <button type="button" data-act="help">How to play</button>
      </div>
    </div>`;
  }

  function showIdle() {
    running = false;
    paused = false;
    helpOpen = false;
    game = null;
    setOverlay(seenHowto() ? idleCard() : helpCard());
    if (!seenHowto()) helpOpen = true;
    paintHud();
    draw();
  }

  function start() {
    markHowto();
    helpOpen = false;
    paused = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    running = true;
    last = performance.now();
    setOverlay(null);
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud();
    draw();
  }

  function restart() {
    start();
  }

  function pause() {
    if (!running || !game || game.ended) return;
    paused = true;
    setOverlay(pauseCard());
    announce('Paused.');
  }

  function resume() {
    if (!game || game.ended) return;
    paused = false;
    last = performance.now();
    setOverlay(null);
    announce('Resumed.');
  }

  function openHelp() {
    afterHelp = overlay.hidden ? null : overlay.innerHTML;
    helpOpen = true;
    if (running && game && !game.ended) paused = true;
    setOverlay(helpCard());
  }

  function closeHelp() {
    helpOpen = false;
    markHowto();
    if (afterHelp) {
      setOverlay(afterHelp);
      afterHelp = null;
      return;
    }
    if (!game) {
      setOverlay(idleCard());
      return;
    }
    if (game.ended) {
      setOverlay(endCard(game));
      return;
    }
    resume();
  }

  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    const id = g.level.id;
    if (s > (best[id] ?? 0)) {
      best[id] = s;
      try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ }
    }
    paintLevels();
  }

  function paintHud() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const charge = g ? g.batteryWh / G.BATTERY_WH : 1;
    $('[data-orbit]').textContent = g ? String(g.orbit) : '—';
    $('[data-orbits]').textContent = String(level.orbits);
    $('[data-battery]').textContent = g ? `${Math.round(charge * 100)}%` : '—';
    $('[data-light]').textContent = !g ? '—' : g.sunlit ? 'Sunlit' : 'Eclipse';
    $('[data-contacts]').textContent = g ? `${g.contacts}/${level.contacts}` : `0/${level.contacts}`;
    $('[data-photos]').textContent = g ? `${g.photos}/${level.photos}` : `0/${level.photos}`;
    const bar = $('[data-battery-bar]');
    bar.style.width = `${Math.round(charge * 100)}%`;
    bar.classList.toggle('low', charge < G.SAFE_FRACTION + 0.08);
    bar.classList.toggle('safe', !!(g && g.safeMode));
    $('[data-now]').textContent = g?.safeMode
      ? 'Safe mode. Wait for the battery to climb, then press Recover.'
      : g && !g.ended
        ? (g.sunlit ? 'Sun on the panels. A good time to use the radio or camera.' : 'In Earth’s shadow. Power comes only from the battery.')
        : level.summary;
    for (const id of Object.keys(G.LOADS) as (keyof typeof G.LOADS)[]) {
      const btn = root.querySelector<HTMLButtonElement>(`[data-load="${id}"]`);
      if (!btn) continue;
      const on = !!(g && !g.safeMode && g.loads[id]);
      btn.setAttribute('aria-pressed', String(on));
      btn.disabled = !g || g.ended || g.safeMode;
    }
    const rec = $('[data-recover]') as HTMLButtonElement;
    rec.disabled = !g || !g.safeMode || g.ended || g.batteryWh / G.BATTERY_WH < G.SAFE_FRACTION + 0.05;
    const pauseBtn = $('[data-pause]') as HTMLButtonElement;
    pauseBtn.textContent = running && !paused && g && !g.ended ? 'Pause' : 'Start';
    pauseBtn.disabled = false;
    publish();

  }

  function draw() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const phase = g?.phase ?? 0;
    const sunlit = g ? g.sunlit : true;
    const charge = g ? g.batteryWh / G.BATTERY_WH : 1;
    const dayFrac = 1 - level.eclipse;
    const dayW = 640 * dayFrac;
    const x = 20 + phase * 600;
    const y = 210;
    const sunGlow = reduced.matches ? 0 : (sunlit ? 0.35 : 0.08);
    const satFill = sunlit ? '#fff' : '#9aa6d4';
    svg.innerHTML = `
      <rect width="640" height="400" fill="#070b28"/>
      <rect x="0" y="0" width="${dayW}" height="400" fill="#14205c"/>
      <rect x="${dayW}" y="0" width="${640 - dayW}" height="400" fill="#080a1c"/>
      <circle cx="70" cy="70" r="49" fill="none" stroke="#ffd23f" stroke-width="8" pathLength="24" stroke-dasharray=".25 1.75"/>
      <circle cx="70" cy="70" r="68" fill="#ffbd4a" opacity=".06"/>
      <circle cx="70" cy="70" r="36" fill="#ffd23f" opacity="${0.9 + sunGlow}"/>
      <text x="70" y="122" text-anchor="middle" fill="#ffd23f" font-size="13" font-family="IBM Plex Mono, ui-monospace, monospace">SUN</text>
      <line x1="${dayW}" y1="24" x2="${dayW}" y2="376" stroke="#ea0303" stroke-width="3" stroke-dasharray="6 8"/>
      <text x="${Math.min(dayW + 12, 560)}" y="44" fill="#a4c9ff" font-size="13" font-family="IBM Plex Mono, ui-monospace, monospace">ECLIPSE</text>
      <ellipse cx="320" cy="400" rx="220" ry="80" fill="#1d2a6b"/>
      <ellipse cx="320" cy="400" rx="220" ry="80" fill="none" stroke="#6fd3a0" stroke-width="2"/>
      <g transform="translate(${x.toFixed(1)} ${y})">
        <rect x="-14" y="-10" width="28" height="20" rx="2" fill="${satFill}"/>
        <rect x="-30" y="-8" width="14" height="16" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="16" y="-8" width="14" height="16" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        ${sunlit ? '<rect x="-30" y="-8" width="14" height="16" fill="#ffd23f" opacity=".45"/><rect x="16" y="-8" width="14" height="16" fill="#ffd23f" opacity=".45"/>' : ''}
      </g>
      <rect x="24" y="340" width="200" height="16" rx="8" fill="#121a46" stroke="#2b3a85"/>
      <rect x="24" y="340" width="${Math.max(2, 200 * charge)}" height="16" rx="8" fill="${charge < G.SAFE_FRACTION ? '#ea0303' : charge < 0.4 ? '#ffd23f' : '#6fd3a0'}"/>
      <text x="24" y="332" fill="#e8ecff" font-size="12" font-family="IBM Plex Mono, ui-monospace, monospace">Battery ${Math.round(charge * 100)}%${g?.safeMode ? ' · SAFE MODE' : ''}</text>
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
    } else if (!game) {
      // Keep the idle scene painted once; no need to move it.
    }
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => {
    if (!unlocked(i)) return;
    levelIndex = i;
    showIdle();
    paintLevels();
  }));

  $('[data-pause]').addEventListener('click', () => {
    if (!game || game.ended || !running) start();
    else if (paused) resume();
    else pause();
  });
  $('[data-restart]').addEventListener('click', () => {
    if (game && running && !game.ended && !paused) {
      restart();
      return;
    }
    if (!game) start();
    else restart();
  });
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-recover]').addEventListener('click', () => {
    if (!game) return;
    G.recover(game);
    paintHud();
    announce(game.safeMode ? 'Still charging.' : 'Left safe mode. Beacon is on.');
  });
  for (const id of Object.keys(G.LOADS) as (keyof typeof G.LOADS)[]) {
    root.querySelector(`[data-load="${id}"]`)?.addEventListener('click', () => {
      if (!game || game.ended || game.safeMode) return;
      G.setLoad(game, id, !game.loads[id]);
      paintHud();
    });
  }
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start') start();
    else if (act === 'restart') restart();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') {
      if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1;
      paintLevels();
      showIdle();
      start();
    }
  });

  window.addEventListener('keydown', ev => {
    if (!root.contains(document.activeElement) && ev.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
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
    } else if (key === 'r' || key === 'R') {
      if (game?.safeMode) { ev.preventDefault(); G.recover(game); paintHud(); }
    } else if (key === '1' || key === '2' || key === '3') {
      const id = key === '1' ? 'beacon' : key === '2' ? 'radio' : 'camera';
      if (game && !game.ended && !game.safeMode) {
        ev.preventDefault();
        G.setLoad(game, id, !game.loads[id]);
        paintHud();
      }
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
      battery: g ? g.batteryWh / G.BATTERY_WH : 1,
      sunlit: g ? !!g.sunlit : true,
      safe: !!(g && g.safeMode),
      beacon: !!(g && g.loads.beacon),
      radio: !!(g && g.loads.radio),
      camera: !!(g && g.loads.camera),
      contacts: g ? g.contacts : 0,
      photos: g ? g.photos : 0,
      orbit: g ? g.orbit : 1,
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
    const first = crew.filter(s => s.camera && s.sunlit && !s.safe);
    const second = crew.filter(s => s.radio && !s.safe);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = root.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Team goal met!' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
      : 'Join the live class to try the team goal.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: battery ${Math.round(s.battery * 100)}%${s.safe ? ' · safe mode' : s.sunlit ? ' · sunlit' : ' · eclipse'}`;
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
