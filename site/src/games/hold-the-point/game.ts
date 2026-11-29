import { useGameShortcut } from '../keyboard';
// Hold the Point: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { patch } from '../patches.mjs';
import { createFeel } from './feel';
import { bindStageHold } from './input.mjs';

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
  const feel = createFeel('hold-the-point:muted');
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
    } catch { /* private mode */ }
    return out;
  })();

  let levelIndex = 0, game: Game | null = null, running = false, paused = false, helpOpen = false, afterHelp: string | null = null, last = performance.now();
  let wasSat = false, wasInside = false, wasContact = false, flash: { kind: string; t: number } | null = null, wheelSpin = 0;
  const keys = new Set<string>();
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let classroom: { status: string; callsign: string; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;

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
  const markHowto = () => { try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ } };
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const helpCard = () => `<div class="card"><h3>How to play</h3><ul class="steps">${STEPS.map((s, i) => `<li><strong>${i + 1}. ${s.title}</strong> ${s.text}</li>`).join('')}</ul><div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  const idleCard = () => {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">${patch('point', 'Hold the Point')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <p>Hold either side of the stage, or select Left or Right and then Coast. Stay inside ${G.LIMIT_DEG}° while the contact is open. If the wheel fills, it cannot add torque that way.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const pauseCard = () => `<div class="card"><h3>Paused</h3><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Point held' : 'Run over'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button></div></div>`;
  };
  function showIdle() { clearSteering(); running = false; paused = false; helpOpen = false; game = null; root.dataset.playing = '0'; setOverlay(idleCard()); paintHud(); draw(); }
  function start() {
    clearSteering();
    markHowto(); helpOpen = false; paused = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    running = true; last = performance.now(); wasSat = false; wasInside = false; wasContact = false; flash = null;
    root.dataset.playing = '1'; root.dataset.levels = '0';
    setOverlay(null); feel.unlock();
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud(); draw();
  }
  function pause() { if (!running || !game || game.ended) return; clearSteering(); paused = true; setOverlay(pauseCard()); announce('Paused.'); paintHud(); }
  function resume() { if (!game || game.ended) return; paused = false; last = performance.now(); setOverlay(null); announce('Resumed.'); paintHud(); }
  function openHelp() { afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; clearSteering(); if (running && game && !game.ended) paused = true; setOverlay(helpCard()); paintHud(); }
  function closeHelp() {
    helpOpen = false; markHowto();
    if (afterHelp) { setOverlay(afterHelp); afterHelp = null; paintHud(); return; }
    if (!game) { setOverlay(idleCard()); paintHud(); return; }
    if (game.ended) { setOverlay(endCard(game)); paintHud(); return; }
    resume();
  }
  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    if (s > (best[g.level.id] ?? 0)) { best[g.level.id] = s; try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ } }
    paintLevels();
  }
  function paintMute() {
    const btn = $('[data-mute]') as HTMLButtonElement;
    if (!btn) return;
    btn.textContent = feel.muted ? 'Muted' : 'Sound';
    btn.setAttribute('aria-pressed', String(feel.muted));
    btn.setAttribute('aria-label', feel.muted ? 'Sound is muted' : 'Sound is on');
    btn.title = btn.getAttribute('aria-label') ?? '';
  }
  function clearSteering() {
    if (stageHold.holding) stageHold.release();
    else if (keys.size) cmd(0);
    keys.clear();
  }
  function cmd(v: number) { if (game && !game.ended) { G.setCommand(game, v); paintHud(); } }
  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    $('[data-error]').textContent = g ? `${g.thetaDeg >= 0 ? '+' : ''}${g.thetaDeg.toFixed(1)}°` : '—';
    $('[data-rate]').textContent = g ? `${g.omegaDegS.toFixed(1)}°/s` : '—';
    $('[data-hold]').textContent = g ? `${g.holdS.toFixed(1)}/${level.holdS} s` : `0/${level.holdS} s`;
    $('[data-window]').textContent = !g ? '—' : g.inContact ? (Math.abs(g.thetaDeg) <= G.LIMIT_DEG ? 'Holding' : 'Outside 8°') : 'Waiting';
    $('[data-now]').textContent = g && !g.ended
      ? (g.saturated ? 'The wheel is full that way. Coast or pulse the other way.' : g.inContact
        ? (Math.abs(g.thetaDeg) <= G.LIMIT_DEG ? 'Inside 8°. Hold it there.' : 'The contact window is open, but you are outside 8°.')
        : 'Get the error small before the contact window opens.')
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
      const v = Number(btn.getAttribute('data-cmd'));
      btn.setAttribute('aria-pressed', String(Math.abs(v - (g?.command ?? 0)) < 0.15 && (v !== 0 || Math.abs(g?.command ?? 0) < 0.15)));
      btn.disabled = helpOpen || !g || g.ended;
    });
    ($('[data-pause]') as HTMLButtonElement).textContent = helpOpen ? 'Close help' : !running || !g || g.ended ? 'Start' : paused ? 'Resume' : 'Pause';
    publish();
  }

  function draw() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const theta = g?.thetaDeg ?? level.startDeg;
    const inside = Math.abs(theta) <= G.LIMIT_DEG;
    const color = !g ? '#9aa6d4' : g.saturated ? '#ff7979' : inside && g.inContact ? '#76e7a2' : inside ? '#ffd23f' : '#ff7979';
    const hFrac = g ? g.h / G.H_MAX : 0;
    const flashOn = flash && (performance.now() - flash.t) < 240 && !reduced.matches;
    const contactOpen = !!g?.inContact;
    const cone = G.LIMIT_DEG;
    wheelSpin += (g ? g.h / G.H_MAX : 0) * 18;
    const spokes = [0, 60, 120, 180, 240, 300].map(a => {
      const rot = a + wheelSpin;
      return `<line x1="0" y1="0" x2="0" y2="-11" transform="rotate(${rot.toFixed(1)})" stroke="#0b1240" stroke-width="2"/>`;
    }).join('');
    svg.innerHTML = `
      <rect width="640" height="400" fill="#050815"/>
      ${flashOn ? `<rect width="640" height="400" fill="${color}" opacity=".16"/>` : ''}
      <circle cx="320" cy="620" r="280" fill="#0d1b3a"/>
      <path d="M80 400 Q320 300 560 400" fill="#12325f"/>
      ${contactOpen ? `<path d="M320 70 L${(320 - 130 * Math.tan(cone * Math.PI / 180)).toFixed(1)} 300 L${(320 + 130 * Math.tan(cone * Math.PI / 180)).toFixed(1)} 300 Z" fill="#76e7a2" opacity=".12"/>` : ''}
      <path d="M320 70 L${(320 - 130 * Math.tan(cone * Math.PI / 180)).toFixed(1)} 300 L${(320 + 130 * Math.tan(cone * Math.PI / 180)).toFixed(1)} 300 Z" fill="none" stroke="${contactOpen ? '#76e7a2' : '#2b3a85'}" stroke-width="2" stroke-dasharray="4 8"/>
      <line x1="320" y1="70" x2="320" y2="300" stroke="#a4c9ff" stroke-width="1.5" opacity=".7"/>
      <g transform="translate(320 200) rotate(${theta.toFixed(2)})">
        <rect x="-20" y="-18" width="40" height="36" rx="3" fill="#fff"/>
        <rect x="-44" y="-14" width="20" height="28" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="24" y="-14" width="20" height="28" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <path d="M0 -18 v-36" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
        <circle cx="0" cy="4" r="13" fill="#c8d0f0" stroke="#0b1240" stroke-width="2"/>
        ${spokes}
        <circle cx="0" cy="4" r="3" fill="${g?.saturated ? '#ff7979' : '#0b1240'}"/>
      </g>
      ${contactOpen ? `<text x="320" y="36" text-anchor="middle" fill="${inside ? '#76e7a2' : '#ff7979'}" font-size="16" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">${inside ? 'Holding the point' : 'Outside 8°'}</text>` : ''}
      ${g?.saturated ? `<text x="320" y="58" text-anchor="middle" fill="#ff7979" font-size="14" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">Wheel saturated</text>` : ''}
    `;
  }

  function stickFromEvent(ev: PointerEvent) {
    if (!game || game.ended) return;
    const r = svg.getBoundingClientRect();
    const x = (ev.clientX - r.left) / Math.max(1, r.width);
    // Left side of the stage matches the Left button (+1 on the wheel).
    const v = Math.max(-1, Math.min(1, (0.5 - x) * 2));
    G.setCommand(game, v);
    paintHud();
  }

  function juice(g: Game) {
    const inside = Math.abs(g.thetaDeg) <= G.LIMIT_DEG;
    if (g.inContact && !wasContact) { feel.warn(); flash = { kind: 'warn', t: performance.now() }; announce('Contact window open.'); }
    wasContact = g.inContact;
    if (g.inContact && inside && !wasInside) { feel.contact(); flash = { kind: 'ok', t: performance.now() }; }
    wasInside = g.inContact && inside;
    if (g.saturated && !wasSat) { feel.safe(); flash = { kind: 'bad', t: performance.now() }; announce('The wheel is full.'); }
    wasSat = g.saturated;
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      if (!stageHold.holding && keys.size) {
        const left = keys.has('ArrowLeft') || keys.has('a');
        const right = keys.has('ArrowRight') || keys.has('d');
        const coast = keys.has('ArrowDown') || keys.has('s') || keys.has(' ');
        G.setCommand(game, coast ? 0 : Number(left) - Number(right));
      }
      G.step(game, {}, dt);
      juice(game);
      if (game.ended) {
        running = false; root.dataset.playing = '0';
        recordStars(game);
        if (game.won) feel.success(); else feel.fail();
        setOverlay(endCard(game)); announce(game.message);
      }
      paintHud(); draw();
    } else if (flash && now - flash.t < 280) draw();
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  const muteBtn = root.querySelector('[data-mute]');
  if (muteBtn) muteBtn.addEventListener('click', () => { feel.setMuted(!feel.muted); paintMute(); });
  root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach(btn => btn.addEventListener('click', () => cmd(Number(btn.getAttribute('data-cmd')))));
  svg.style.touchAction = 'none';
  const stageHold = bindStageHold(svg, window, {
    doc: document,
    canHold: () => running && !paused && !helpOpen,
    onHold: stickFromEvent,
    onRelease: () => { keys.clear(); cmd(0); },
  });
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
    if (!useGameShortcut(ev, root) || ev.repeat) return;
    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (running && !paused && ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'a', 'd', 's', ' '].includes(k)) { keys.add(k); ev.preventDefault(); }
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (k === 'p' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'm') { ev.preventDefault(); feel.setMuted(!feel.muted); paintMute(); }
  });
  window.addEventListener('keyup', ev => {
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (keys.delete(key) && !keys.size && !stageHold.holding) cmd(0);
  });

  // ---- The class room over MoQ ----

  type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
  type StationState = import('./net').StationState;
  let mode: 'missions' | 'live' = 'missions';
  const classStatus = root.querySelector<HTMLElement>('[data-class-status]');
  const classPanel = root.closest('.game-page')?.querySelector<HTMLElement>('[data-class-panel]');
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
    const board = classPanel?.querySelector('[data-class-board]');
    const total = classPanel?.querySelector('[data-class-total]');
    const feedEl = classPanel?.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => s.level === local.level);
    const first = crew.filter(s => s.command !== 0 && s.command * s.errorDeg > 0);
    const second = crew.filter(s => s.inContact && Math.abs(s.errorDeg) <= 3 && !s.saturated);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = classPanel?.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'One station is inside 8°, another still has wheel room' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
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
    if (next === 'missions' && mode === 'missions') { root.dataset.levels = root.dataset.levels === '1' ? '0' : '1'; return; }
    if (next === mode) return;
    mode = next;
    root.dataset.levels = '0';
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)));
    const live = root.querySelector<HTMLElement>('[data-live]');
    if (live) live.hidden = mode !== 'live';
    if (classPanel) classPanel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintMute();
  paintLevels(); showIdle(); requestAnimationFrame(tick);
}
