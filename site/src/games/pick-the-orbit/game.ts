// Pick the Orbit: drawing, input and the mission loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-pto]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const altInput = $<HTMLInputElement>('[data-alt]');
  const incInput = $<HTMLInputElement>('[data-inc]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'pick-the-orbit:best';
  const howtoKey = 'pick-the-orbit:how-to-seen';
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

  let levelIndex = 0, game: Game | null = null, running = false, helpOpen = false, afterHelp: string | null = null;
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const announce = (t: string) => { statusLine.textContent = t; };
  const unlocked = (i: number) => i === 0 || (best[G.LEVELS[i - 1].id] ?? 0) >= 1;
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock; b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : '★'.repeat(s) + '☆'.repeat(3 - s);
      b.setAttribute('aria-label', `Mission ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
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
    return `<div class="card">${patch('orbit', 'Pick the Orbit')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <p>A circular low-Earth orbit. Period and eclipse depend on altitude. The highest latitude you fly over depends on inclination.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Mission fit' : 'Not yet'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'again'}">${next && g.won ? 'Next mission' : 'Try again'}</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  function showIdle() { running = false; helpOpen = false; game = null; setOverlay(seenHowto() ? idleCard() : helpCard()); if (!seenHowto()) helpOpen = true; paintHud(); draw(); }
  function start() {
    markHowto(); helpOpen = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    running = true;
    altInput.value = String(game.altKm);
    incInput.value = String(game.incDeg);
    setOverlay(null);
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud(); draw();
  }
  function openHelp() { afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; setOverlay(helpCard()); }
  function closeHelp() { helpOpen = false; markHowto(); if (afterHelp) { setOverlay(afterHelp); afterHelp = null; return; } if (!game) { setOverlay(idleCard()); return; } if (game.ended) { setOverlay(endCard(game)); return; } setOverlay(null); }
  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    if (s > (best[g.level.id] ?? 0)) { best[g.level.id] = s; try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ } }
    paintLevels();
  }
  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const alt = g?.altKm ?? 500, inc = g?.incDeg ?? 50;
    $('[data-alt-out]').textContent = `${Math.round(alt)} km`;
    $('[data-inc-out]').textContent = `${inc.toFixed(1)}°`;
    $('[data-period]').textContent = `${G.periodMin(alt).toFixed(1)} min`;
    $('[data-passes]').textContent = G.passesPerDay(alt).toFixed(1);
    $('[data-eclipse]').textContent = `${(G.eclipseFraction(alt) * 100).toFixed(1)}%`;
    $('[data-lat]').textContent = `${G.maxLatitude(inc).toFixed(1)}°`;
    $('[data-now]').textContent = level.summary;
    const fit = G.fits(level, alt, inc);
    const bar = $('[data-fit-bar]');
    bar.style.width = fit.ok ? '100%' : '40%';
    bar.classList.toggle('ok', fit.ok);
    $('[data-fit]').textContent = !g ? '—' : fit.ok ? 'Fits' : 'Not yet';
    altInput.disabled = !g || g.ended;
    incInput.disabled = !g || g.ended;
    ($('[data-confirm]') as HTMLButtonElement).disabled = !g || g.ended;
    ($('[data-pause]') as HTMLButtonElement).textContent = running && g && !g.ended ? 'Confirm' : 'Start';
    publish();

  }
  function draw() {
    const g = game;
    const alt = g?.altKm ?? 500, inc = g?.incDeg ?? 50;
    const rx = 90 + ((alt - G.ALT_MIN) / (G.ALT_MAX - G.ALT_MIN)) * 70;
    const tilt = (inc / 90) * 55;
    const satAngle = reduced.matches ? 20 : 20;
    const satX = 320 + rx * Math.cos(satAngle * Math.PI / 180);
    const satY = 200 + (rx * 0.55) * Math.sin(satAngle * Math.PI / 180);
    svg.innerHTML = `
      <rect width="640" height="400" fill="#070b28"/>
      <circle cx="320" cy="200" r="72" fill="#1d2a6b"/>
      <circle cx="320" cy="200" r="74" fill="none" stroke="#87cdf5" stroke-width="3" opacity=".6"/>
      <g fill="none" stroke="#779bc2" opacity=".65"><ellipse cx="320" cy="200" rx="32" ry="72"/><path d="M248 200h144M320 128v144"/></g>
      <ellipse cx="320" cy="200" rx="72" ry="22" fill="none" stroke="#6fd3a0" stroke-width="2"/>
      <g transform="translate(320 200) rotate(${(-tilt).toFixed(1)})">
        <ellipse cx="0" cy="0" rx="${rx.toFixed(1)}" ry="${(rx * 0.55).toFixed(1)}" fill="none" stroke="#ffd23f" stroke-width="3"/>
      </g>
      <g transform="translate(${satX.toFixed(1)} ${satY.toFixed(1)})">
        <rect x="-10" y="-8" width="20" height="16" rx="2" fill="#fff"/>
        <rect x="-22" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="12" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
      </g>
      <text x="24" y="36" fill="#a4c9ff" font-size="13" font-family="IBM Plex Mono, ui-monospace, monospace">${Math.round(alt)} km  ·  ${inc.toFixed(1)}°  ·  ${G.periodMin(alt).toFixed(1)} min</text>
    `;
  }
  function applySliders() {
    if (!game || game.ended) return;
    G.setAlt(game, Number(altInput.value));
    G.setInc(game, Number(incInput.value));
    paintHud(); draw();
  }
  function lockIn() {
    if (!game || game.ended) return;
    G.confirm(game);
    recordStars(game);
    setOverlay(endCard(game));
    announce(game.message);
    paintHud();
  }
  function again() {
    if (!game) { start(); return; }
    game = G.reset(game);
    running = true;
    altInput.value = String(game.altKm);
    incInput.value = String(game.incDeg);
    setOverlay(null);
    paintHud(); draw();
    announce('Try a different orbit.');
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (!game || game.ended || !running) start(); else lockIn(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-confirm]').addEventListener('click', () => lockIn());
  altInput.addEventListener('input', applySliders);
  incInput.addEventListener('input', applySliders);
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start') start();
    else if (act === 'again') again();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') { if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); showIdle(); start(); }
  });
  window.addEventListener('keydown', ev => {
    if (ev.target instanceof HTMLElement && ev.target.tagName === 'TEXTAREA') return;
    const k = ev.key;
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else lockIn(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (!game || game.ended || helpOpen) return;
    else if (k === 'ArrowUp') { ev.preventDefault(); G.setAlt(game, game.altKm + 10); altInput.value = String(game.altKm); paintHud(); draw(); }
    else if (k === 'ArrowDown') { ev.preventDefault(); G.setAlt(game, game.altKm - 10); altInput.value = String(game.altKm); paintHud(); draw(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); G.setInc(game, game.incDeg - 1); incInput.value = String(Math.round(game.incDeg * 10) / 10); paintHud(); draw(); }
    else if (k === 'ArrowRight') { ev.preventDefault(); G.setInc(game, game.incDeg + 1); incInput.value = String(Math.round(game.incDeg * 10) / 10); paintHud(); draw(); }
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
    const alt = g?.altKm ?? 500;
    const inc = g?.incDeg ?? 50;
    return {
      level: level.id ?? level.name,
      altKm: alt,
      incDeg: inc,
      periodMin: G.periodMin(alt),
      passes: G.passesPerDay(alt),
      eclipse: G.eclipseFraction(alt),
      fit: G.fits(level, alt, inc).ok,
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
    const first = crew.filter(s => s.incDeg < 45);
    const second = crew.filter(s => s.incDeg > 80);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = root.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Team goal met!' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
      : 'Join the live class to try the team goal.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: ${Math.round(s.altKm)} km / ${s.incDeg.toFixed(1)}° · ${s.periodMin.toFixed(1)} min${s.fit ? ' · fits' : ''}`;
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

  paintLevels(); showIdle();
}
