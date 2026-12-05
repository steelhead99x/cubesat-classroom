import { useGameShortcut } from '../keyboard';
// Hold the Point: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { patch } from '../patches.mjs';
import { icon } from '../icons.mjs';
import { createFeel } from './feel';
import { bindStageHold } from './input.mjs';
import { loadPointingEngine } from './engine';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-htp]');
if (root) init(root);

function init(root: HTMLElement) {
  // The class board sits below the play area, outside the game's own section.
  const page = root.closest('.game-page') ?? root;
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const bestKey = 'hold-the-point:best';
  const howtoKey = 'hold-the-point:how-to-seen';
  const feel = createFeel();
  let engine: Awaited<ReturnType<typeof loadPointingEngine>> = null;
  let rustRound = false;
  void loadPointingEngine().then(loaded => {
    engine = loaded;
    root.dataset.engineReady = loaded ? 'bevy' : 'browser';
  });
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
  let wasSat = false, wasInside = false, wasContact = false, lastAimCue = -Infinity;
  let flash: { kind: string; t: number } | null = null, wheelSpin = 0;
  const keys = new Set<string>();
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let classroom: { status: string; callsign: string; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;
  let pointerHold = false;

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
      <p>Hold the left or right side of the stage, or the buttons. Stay inside ${G.LIMIT_DEG}° while the contact is open. If the wheel fills, it cannot add torque that way.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const pauseCard = () => `<div class="card"><h3>Paused</h3><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Point held' : 'Run over'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p class="hold-result">${g.holdS.toFixed(1)} s on target · Goal ${g.level.holdS} s</p><p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button></div></div>`;
  };
  function showIdle() { feel.stop(); running = false; paused = false; helpOpen = false; game = null; root.dataset.playing = '0'; setOverlay(idleCard()); paintHud(); draw(); }
  function start() {
    markHowto(); helpOpen = false; paused = false;
    releaseInput();
    game = G.createGame(G.LEVELS[levelIndex]);
    rustRound = engine !== null;
    if (rustRound) engine?.start(game.level);
    root.dataset.engine = rustRound ? 'bevy' : 'browser';
    running = true; last = performance.now(); wasSat = false; wasInside = false; wasContact = false; lastAimCue = -Infinity; flash = null;
    root.dataset.playing = '1'; root.dataset.levels = '0';
    setOverlay(null);
    feel.stop(); feel.unlock();
    if (game.level.contactStart > 0) feel.start();
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud(); draw();
  }
  function pause() { if (!running || !game || game.ended) return; feel.stop(); releaseInput(); paused = true; setOverlay(pauseCard()); paintHud(); announce('Paused.'); }
  function resume() { if (!game || game.ended) return; feel.unlock(); paused = false; last = performance.now(); setOverlay(null); paintHud(); announce('Resumed.'); }
  function openHelp() { feel.stop(); afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; if (running && game && !game.ended) { releaseInput(); paused = true; } setOverlay(helpCard()); paintHud(); }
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
    const btn = $<HTMLButtonElement>('[data-mute]');
    btn.setAttribute('aria-pressed', String(!feel.muted));
    btn.title = feel.muted ? 'Sound off' : 'Sound on';
    btn.innerHTML = icon(feel.muted ? 'sound-off' : 'sound-on');
  }
  function toggleSound() {
    feel.setMuted(!feel.muted);
    paintMute();
    if (!feel.muted) feel.enabled();
  }
  function cmd(v: number) { if (game && !game.ended && !paused) { G.setCommand(game, v); paintHud(); } }
  let assistivePulse: number | undefined;
  function releaseInput() {
    if (stageHold.holding) stageHold.release();
    pointerHold = false;
    keys.clear();
    window.clearTimeout(assistivePulse);
    if (game && !game.ended) G.setCommand(game, 0);
  }
  function keyboardCommand() {
    if (pointerHold) return;
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    const coast = keys.has('arrowdown') || keys.has('s') || keys.has(' ');
    cmd(coast || left === right ? 0 : left ? 1 : -1);
  }
  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    $('[data-error]').textContent = g ? `${g.thetaDeg >= 0 ? '+' : ''}${g.thetaDeg.toFixed(1)}°` : '—';
    $('[data-rate]').textContent = g ? `${g.omegaDegS.toFixed(1)}°/s` : '—';
    $('[data-hold]').textContent = g ? `${g.holdS.toFixed(1)}/${level.holdS} s` : `0/${level.holdS} s`;
    $('[data-window]').textContent = !g ? '—' : g.inContact ? (Math.abs(g.thetaDeg) <= G.LIMIT_DEG ? 'Holding' : 'Outside 8°')
      : g.t < level.contactStart ? `Contact in ${Math.ceil(level.contactStart - g.t)} s` : 'Contact closed';
    $('[data-now]').textContent = g && !g.ended
      ? (g.saturated ? 'The wheel is full that way. Coast or pulse the other way.' : g.inContact
        ? (Math.abs(g.thetaDeg) <= G.LIMIT_DEG ? 'Inside 8°. Hold it there.' : 'The contact window is open, but you are outside 8°.')
        : 'Get the error small before the contact window opens.')
      : level.summary;
    const wheel = $('[data-wheel-bar]');
    const frac = g ? (g.h / G.H_MAX) : 0;
    $('[data-wheel-load]').textContent = `${Math.round(Math.abs(frac) * 100)}%`;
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
      btn.disabled = !g || g.ended || paused;
    });
    ($('[data-pause]') as HTMLButtonElement).textContent = helpOpen ? 'Close help' : !running || !g || g.ended ? 'Start' : paused ? 'Resume' : 'Pause';
    publish();
  }

  function draw() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const theta = g?.thetaDeg ?? level.startDeg;
    const inside = Math.abs(theta) <= G.LIMIT_DEG;
    const color = !g ? '#9aa6d4' : g.saturated ? '#ff7979' : inside && g.inContact ? '#76e7a2' : inside ? '#ffd23f' : '#ff7979';
    const flashOn = flash && (performance.now() - flash.t) < 240 && !reduced.matches;
    const contactOpen = !!g?.inContact;
    const cone = G.LIMIT_DEG;
    const cx = 320, cy = 218, radius = 135, angle = cone * Math.PI / 180;
    const x = Math.sin(angle) * radius;
    const y = cy - Math.cos(angle) * radius;
    const track = `M${cx} ${cy} L${cx - x} ${y} A${radius} ${radius} 0 0 1 ${cx + x} ${y} Z`;
    const clock = (t: number) => 52 + t / level.duration * 536;
    wheelSpin += reduced.matches ? 0 : (g ? g.h / G.H_MAX : 0) * 18;
    const spokes = [0, 60, 120, 180, 240, 300].map(a => {
      const rot = a + wheelSpin;
      return `<line x1="0" y1="0" x2="0" y2="-11" transform="rotate(${rot.toFixed(1)})" stroke="#0b1240" stroke-width="2"/>`;
    }).join('');
    svg.innerHTML = `
      <defs><radialGradient id="htp-sky"><stop stop-color="#1f405f"/><stop offset="1" stop-color="#081524"/></radialGradient></defs>
      <rect width="640" height="400" fill="url(#htp-sky)"/>
      <g opacity=".27" stroke="#779bbf" stroke-width="1">
        <path d="M320 92v250M186 218h268"/>
        <circle cx="320" cy="218" r="55" fill="none"/><circle cx="320" cy="218" r="93" fill="none"/><circle cx="320" cy="218" r="135" fill="none"/>
      </g>
      ${flashOn ? `<rect width="640" height="400" fill="${color}" opacity=".16"/>` : ''}
      <path d="${track}" fill="${contactOpen ? '#76e7a235' : '#a4c9ff15'}" stroke="${contactOpen ? '#a1f0ba' : '#8bb7e2'}" stroke-width="1.6"/>
      <line x1="${cx}" y1="76" x2="${cx}" y2="${cy + 42}" stroke="#c5e1ff" stroke-width="1.5" stroke-dasharray="4 7"/>
      <text x="${cx}" y="76" fill="#d5e8ff" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="15">TARGET</text>
      <g transform="translate(${cx} ${cy}) rotate(${theta.toFixed(2)})">
        <rect x="-20" y="-18" width="40" height="36" rx="3" fill="#fff"/>
        <rect x="-44" y="-14" width="20" height="28" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="24" y="-14" width="20" height="28" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <path d="M0 -20 v-90" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
        <path d="M0 -119l-5 10h10z" fill="${color}"/>
        <circle cx="0" cy="4" r="13" fill="#c8d0f0" stroke="#0b1240" stroke-width="2"/>
        ${spokes}
        <circle cx="0" cy="4" r="3" fill="${g?.saturated ? '#ff7979' : '#0b1240'}"/>
      </g>
      ${contactOpen ? `<text x="320" y="36" text-anchor="middle" fill="${inside ? '#76e7a2' : '#ff7979'}" font-size="16" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">${inside ? 'Holding the point' : 'Outside 8°'}</text>` : ''}
      <g transform="translate(0 365)" fill="#d3e5fc" font-size="16" font-family="IBM Plex Mono, monospace">
        <text x="52" y="-10">CONTACT WINDOW</text>
        <text x="588" y="-10" text-anchor="end">${Math.floor(g?.t ?? 0)} / ${level.duration} s</text>
        <path d="M52 0H588" stroke="#5f81a4" stroke-width="4" stroke-linecap="round"/>
        <path d="M${clock(level.contactStart)} 0H${clock(level.contactEnd)}" stroke="#a4c9ff" stroke-width="5" stroke-linecap="round"/>
        <circle cx="${clock(g?.t ?? 0)}" r="5" fill="#fff" stroke="#23435f" stroke-width="1.5"/>
      </g>
      ${g?.saturated ? `<text x="320" y="58" text-anchor="middle" fill="#ff7979" font-size="14" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">Wheel saturated</text>` : ''}
    `;
  }

  function stickFromEvent(ev: PointerEvent) {
    if (!game || game.ended || paused) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const position = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(matrix.inverse());
    const x = position.x / svg.viewBox.baseVal.width;
    // Left side of the stage matches the Left button (+1 on the wheel).
    const v = Math.max(-1, Math.min(1, (0.5 - x) * 2));
    G.setCommand(game, v);
    paintHud();
  }

  function juice(g: Game) {
    const now = performance.now();
    // The score still uses 8°. One extra degree of clearance keeps the audio from chattering at the edge.
    const inside = g.inContact && Math.abs(g.thetaDeg) <= G.LIMIT_DEG + (wasInside ? 1 : 0);
    if (g.saturated && !wasSat) {
      feel.saturation(); flash = { kind: 'bad', t: now }; announce('The wheel is full.');
    } else if (g.inContact && !wasContact) {
      feel.window(); flash = { kind: 'warn', t: now }; announce('Contact window open.');
    } else if (g.inContact && inside !== wasInside && now - lastAimCue >= 500) {
      if (inside) { feel.acquire(); flash = { kind: 'ok', t: now }; }
      else feel.drift();
      lastAimCue = now;
    }
    if (g.saturated) wasSat = true;
    else if (Math.abs(g.h) < G.H_MAX * 0.9) wasSat = false;
    wasContact = g.inContact;
    wasInside = inside;
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      if (rustRound && engine) engine.step(game, dt);
      else G.step(game, {}, dt);
      if (game.ended) {
        running = false; root.dataset.playing = '0';
        recordStars(game);
        feel.stop();
        if (game.won) feel.success(); else feel.fail();
        setOverlay(endCard(game)); announce(game.message);
      } else juice(game);
      paintHud(); draw();
    } else if (flash && now - flash.t < 280) draw();
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-mute]').addEventListener('click', toggleSound);
  for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-cmd]')) {
    const torque = Number(btn.dataset.cmd);
    if (!torque) { btn.addEventListener('click', () => { releaseInput(); paintHud(); }); continue; }
    bindStageHold(btn, window, {
      onHold: () => { pointerHold = true; cmd(torque); },
      onRelease: () => { if (pointerHold) { releaseInput(); paintHud(); } },
    });
    btn.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault(); ev.stopPropagation();
      if (!ev.repeat) cmd(torque);
    });
    btn.addEventListener('keyup', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); releaseInput(); paintHud(); }
    });
    btn.addEventListener('blur', () => { releaseInput(); paintHud(); });
    // Assistive technology can invoke a button without producing keyboard or pointer events.
    btn.addEventListener('click', ev => {
      if (ev.detail === 0) {
        releaseInput(); cmd(torque);
        assistivePulse = window.setTimeout(() => { releaseInput(); paintHud(); }, 180);
      }
    });
  }
  svg.style.touchAction = 'none';
  const stageHold = bindStageHold(svg, window, {
    doc: document,
    canHold: () => running && !paused && !helpOpen,
    onHold: (ev: PointerEvent) => { pointerHold = true; stickFromEvent(ev); },
    onRelease: () => { releaseInput(); paintHud(); },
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
    if (!useGameShortcut(ev, root)) return;
    const k = ev.key;
    if (['arrowleft', 'arrowright', 'arrowdown', 'a', 'd', 's', ' '].includes(k.toLowerCase())) {
      if (!running || paused) return;
      keys.add(k.toLowerCase()); ev.preventDefault(); keyboardCommand();
    }
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); if (!ev.repeat) toggleSound(); }
  });
  window.addEventListener('keyup', ev => { if (keys.delete(ev.key.toLowerCase())) keyboardCommand(); });

  // ---- The class room over MoQ ----

  type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
  type StationState = import('./net').StationState;
  let mode: 'missions' | 'live' = 'missions';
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
    const board = page.querySelector('[data-class-board]');
    const total = page.querySelector('[data-class-total]');
    const feedEl = page.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => s.level === local.level);
    const first = crew.filter(s => s.command !== 0 && s.command * s.errorDeg > 0);
    const second = crew.filter(s => s.inContact && Math.abs(s.errorDeg) <= 3 && !s.saturated);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = page.querySelector('[data-crew-result]');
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
    feel.stop();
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
    const panel = page.querySelector<HTMLElement>('[data-class-panel]');
    if (live) live.hidden = mode !== 'live';
    if (panel) panel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintMute();
  paintLevels(); showIdle(); requestAnimationFrame(tick);
}
