// Hold the Point: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-htp]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const bestKey = 'hold-the-point:best';
  const howtoKey = 'hold-the-point:how-to-seen';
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

  let levelIndex = 0, game: Game | null = null, running = false, paused = false, helpOpen = false, afterHelp: string | null = null, last = performance.now();
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const announce = (t: string) => { statusLine.textContent = t; };
  const unlocked = (i: number) => i === 0 || (best[G.LEVELS[i - 1].id] ?? 0) >= 1;
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock; b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : '★'.repeat(s) + '☆'.repeat(3 - s);
      b.setAttribute('aria-label', `Level ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
    });
  }
  const seenHowto = () => { try { return localStorage.getItem(howtoKey) === '1'; } catch { return false; } };
  const markHowto = () => { try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ } };
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const helpCard = () => `<div class="card"><h3>How to play</h3><ul class="steps">${STEPS.map((s, i) => `<li><span class="pic">${icon(s.pic, 22)}</span><strong>${i + 1}. ${s.title}</strong><span>${s.text}</span></li>`).join('')}</ul><div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  const idleCard = () => {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">${patch('point', 'Hold the Point')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <p>One reaction wheel. Stay inside ${G.LIMIT_DEG}° during the contact window. If the wheel fills up, it cannot add more torque that way.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const pauseCard = () => `<div class="card"><h3>Paused</h3><p>The CubeSat is on hold. Pointing error and wheel speed stay as they are.</p><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Point held' : 'Run over'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  function showIdle() { running = false; paused = false; helpOpen = false; game = null; setOverlay(seenHowto() ? idleCard() : helpCard()); if (!seenHowto()) helpOpen = true; paintHud(); draw(); }
  function start() { markHowto(); helpOpen = false; paused = false; game = G.createGame(G.LEVELS[levelIndex]); running = true; last = performance.now(); setOverlay(null); announce(`Started ${G.LEVELS[levelIndex].name}.`); paintHud(); draw(); }
  function pause() { if (!running || !game || game.ended) return; paused = true; setOverlay(pauseCard()); announce('Paused.'); }
  function resume() { if (!game || game.ended) return; paused = false; last = performance.now(); setOverlay(null); announce('Resumed.'); }
  function openHelp() { afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; if (running && game && !game.ended) paused = true; setOverlay(helpCard()); }
  function closeHelp() { helpOpen = false; markHowto(); if (afterHelp) { setOverlay(afterHelp); afterHelp = null; return; } if (!game) { setOverlay(idleCard()); return; } if (game.ended) { setOverlay(endCard(game)); return; } resume(); }
  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    if (s > (best[g.level.id] ?? 0)) { best[g.level.id] = s; try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ } }
    paintLevels();
  }
  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    $('[data-error]').textContent = g ? `${g.thetaDeg >= 0 ? '+' : ''}${g.thetaDeg.toFixed(1)}°` : '—';
    $('[data-rate]').textContent = g ? `${g.omegaDegS.toFixed(1)}°/s` : '—';
    $('[data-hold]').textContent = g ? `${g.holdS.toFixed(1)}/${level.holdS} s` : `0/${level.holdS} s`;
    $('[data-window]').textContent = !g ? '—' : g.inContact ? 'Open' : 'Waiting';
    $('[data-now]').textContent = g && !g.ended
      ? (g.saturated ? 'The wheel is full that way. Coast or pulse the other way.' : g.inContact
        ? (Math.abs(g.thetaDeg) <= G.LIMIT_DEG ? 'Inside the limit. Hold it there.' : 'The contact window is open, but you are outside 8°.')
        : 'Wait for the contact window, and get the error small.')
      : level.summary;
    const wheel = $('[data-wheel-bar]');
    const frac = g ? (g.h / G.H_MAX) : 0;
    wheel.style.width = `${Math.abs(frac) * 50}%`;
    wheel.style.marginLeft = frac >= 0 ? '50%' : `${50 + frac * 50}%`;
    wheel.classList.toggle('hot', !!(g && g.saturated));
    const ok = $('[data-error-bar]');
    const err = g ? Math.max(0, Math.min(1, 1 - Math.abs(g.thetaDeg) / (G.LIMIT_DEG * 2))) : 0;
    ok.style.width = `${Math.round(err * 100)}%`;
    ok.classList.toggle('ok', !!(g && Math.abs(g.thetaDeg) <= G.LIMIT_DEG));
    root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(Number(btn.getAttribute('data-cmd')) === (g?.command ?? 0)));
      btn.disabled = !g || g.ended;
    });
    ($('[data-pause]') as HTMLButtonElement).textContent = running && !paused && g && !g.ended ? 'Pause' : 'Start';
    publish();

  }
  function draw() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const theta = g?.thetaDeg ?? level.startDeg;
    const inside = Math.abs(theta) <= G.LIMIT_DEG;
    const color = !g ? '#9aa6d4' : inside ? '#76e7a2' : '#ff7979';
    const hFrac = g ? g.h / G.H_MAX : 0;
    svg.innerHTML = `
      <rect width="640" height="400" fill="#070b28"/>
      <ellipse cx="320" cy="400" rx="260" ry="80" fill="#1d2a6b"/>
      <path d="M40 300h560" stroke="#ea0303" stroke-width="2"/>
      <path d="M320 70 L305 300 L335 300 Z" fill="none" stroke="#2b3a85" stroke-width="2" stroke-dasharray="4 8"/>
      <circle cx="320" cy="200" r="85" stroke="#685ea1" fill="none"/>
      <circle cx="320" cy="200" r="80" fill="none" stroke="#afa6e1" stroke-width="5" pathLength="60" stroke-dasharray="0.2 0.8"/>
      <g transform="translate(320 200) rotate(${theta.toFixed(2)})">
        <rect x="-18" y="-16" width="36" height="32" rx="3" fill="#fff"/>
        <rect x="-40" y="-12" width="18" height="24" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="22" y="-12" width="18" height="24" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <path d="M0 -16v-28" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="7" fill="${color}"/>
      </g>
      <text x="24" y="36" fill="#a4c9ff" font-size="13" font-family="IBM Plex Mono, ui-monospace, monospace">${g ? `Error ${theta.toFixed(1)}°  ·  Wheel ${(hFrac * 100).toFixed(0)}%` : level.summary}</text>
    `;
  }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (running && !paused && game && !game.ended) {
      G.step(game, {}, dt);
      if (game.ended) { running = false; recordStars(game); setOverlay(endCard(game)); announce(game.message); }
      paintHud(); draw();
    }
    requestAnimationFrame(tick);
  }
  function cmd(v: number) { if (game && !game.ended) { G.setCommand(game, v); paintHud(); } }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach(btn => btn.addEventListener('click', () => cmd(Number(btn.getAttribute('data-cmd')))));
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start' || act === 'restart') start();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') { if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); showIdle(); start(); }
  });
  window.addEventListener('keydown', ev => {
    if (ev.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
    const k = ev.key;
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { ev.preventDefault(); cmd(-1); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { ev.preventDefault(); cmd(1); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === ' ') { ev.preventDefault(); cmd(0); }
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
      errorDeg: g ? g.thetaDeg : level.startDeg,
      wheel: g ? g.h : 0,
      command: g ? g.command : 0,
      inContact: !!(g && g.inContact),
      saturated: !!(g && g.saturated),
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
    const first = crew.filter(s => s.command !== 0 && s.command * s.errorDeg > 0);
    const second = crew.filter(s => s.inContact && Math.abs(s.errorDeg) <= 3 && !s.saturated);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = root.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Team goal met!' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
      : 'Join the live class to try the team goal.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: error ${s.errorDeg.toFixed(1)}°${s.inContact ? ' · in contact' : ''}${s.saturated ? ' · wheel full' : ''}`;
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

  paintLevels(); showIdle(); requestAnimationFrame(tick);
}
