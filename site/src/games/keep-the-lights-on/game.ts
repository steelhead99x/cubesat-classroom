import { useGameShortcut } from '../keyboard';
// Keep the Lights On: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { patch } from '../patches.mjs';
import { icon } from '../icons.mjs';
import { createFeel } from './feel';
import { loadPowerEngine } from './engine';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-ktlo]');
if (root) init(root);

function init(root: HTMLElement) {
  // The class board sits below the play area, outside the game's own section.
  const page = root.closest('.game-page') ?? root;
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const bestKey = 'keep-the-lights-on:best';
  const howtoKey = 'keep-the-lights-on:how-to-seen';
  const feel = createFeel();
  let engine: Awaited<ReturnType<typeof loadPowerEngine>> = null;
  let rustRound = false;
  void loadPowerEngine().then(loaded => {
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
    } catch { /* private mode or bad JSON */ }
    return out;
  })();

  let levelIndex = 0, game: Game | null = null, running = false, paused = false, helpOpen = false, afterHelp: string | null = null, last = performance.now();
  let wasSunlit: boolean | null = null, wasWindow = false, wasSafe = false, wasLow = false;
  let lastContacts = 0, lastPhotos = 0, flash: { kind: string; t: number } | null = null;
  let classroom: { status: string; callsign: string; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  function announce(text: string) { statusLine.textContent = text; }
  function unlocked(i: number) { return i === 0 || (best[G.LEVELS[i - 1].id] ?? 0) >= 1; }
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock; b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : '★'.repeat(s) + '☆'.repeat(3 - s);
      b.setAttribute('aria-label', `Level ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
    });
  }
  function seenHowto() { try { return localStorage.getItem(howtoKey) === '1'; } catch { return false; } }
  function markHowto() { try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ } }
  function setPlaying(on: boolean) { root.dataset.playing = on ? '1' : '0'; }
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false;
    overlay.innerHTML = html;
  }
  function helpCard() {
    const steps = STEPS.map((s, i) =>
      `<li><strong>${i + 1}. ${s.title}</strong> ${s.text}</li>`
    ).join('');
    return `<div class="card"><h3>How to play</h3><ul class="steps">${steps}</ul><div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  }
  function idleCard() {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">
      ${patch('power', 'Keep the Lights On')}
      <h3>${level.name}</h3>
      <p class="goal">${level.summary}</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button>
      <button type="button" data-act="help">How to play</button></div>
    </div>`;
  }
  function pauseCard() {
    return `<div class="card"><h3>Paused</h3>
      <div class="row"><button type="button" class="go" data-act="resume">Resume</button>
      <button type="button" data-act="restart">Start again</button></div></div>`;
  }
  function endCard(g: Game) {
    const s = G.starsFor(g);
    const next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card">
      <h3>${g.won ? 'Orbit complete' : 'Run over'}</h3>
      ${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}
      <p class="run-charge">Lowest battery ${Math.round(g.minBattery * 100)}% · Finish ${Math.round(g.batteryWh / G.BATTERY_WH * 100)}%</p>
      <p>${g.message}</p>
      <div class="row">
        <button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button>
      </div>
    </div>`;
  }
  function showIdle() {
    feel.stop();
    running = false; paused = false; helpOpen = false; game = null;
    setPlaying(false);
    setOverlay(idleCard());
    paintHud(); draw();
  }
  function start() {
    markHowto(); helpOpen = false; paused = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    rustRound = engine !== null;
    if (rustRound) engine?.start(game.level);
    root.dataset.engine = rustRound ? 'bevy' : 'browser';
    running = true; last = performance.now();
    wasSunlit = game.sunlit; wasWindow = false; wasSafe = false; wasLow = false; lastContacts = 0; lastPhotos = 0; flash = null;
    setPlaying(true);
    setOverlay(null);
    feel.stop();
    feel.unlock();
    feel.start();
    announce(`Started ${G.LEVELS[levelIndex].name}.`);
    paintHud(); draw();
  }
  function pause() {
    if (!running || !game || game.ended) return;
    feel.stop();
    paused = true; setOverlay(pauseCard()); paintHud(); announce('Paused.');
  }
  function resume() {
    if (!game || game.ended) return;
    feel.unlock();
    paused = false; last = performance.now(); setOverlay(null); paintHud(); announce('Resumed.');
  }
  function openHelp() {
    feel.stop();
    afterHelp = overlay.hidden ? null : overlay.innerHTML;
    helpOpen = true;
    if (running && game && !game.ended) paused = true;
    setOverlay(helpCard());
    paintHud();
  }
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
    if (s > (best[g.level.id] ?? 0)) {
      best[g.level.id] = s;
      try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ }
    }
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
  function toggleLoad(id: keyof typeof G.LOADS) {
    if (!game || game.ended || game.safeMode || paused) return;
    const on = !game.loads[id];
    if (rustRound && engine) engine.setLoad(game, id, on);
    else G.setLoad(game, id, on);
    feel.load(on);
    paintHud();
  }
  function recover() {
    if (!game?.safeMode || paused) return;
    if (rustRound && engine) engine.recover(game);
    else G.recover(game);
    if (!game.safeMode) {
      wasSafe = false;
      feel.recover();
      announce('Recovered from safe mode.');
    }
    paintHud();
  }
  function paintHud() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const charge = g ? g.batteryWh / G.BATTERY_WH : G.START_FRACTION;
    const solar = g ? G.solarWatts(g) : G.SOLAR_W;
    const used = g ? G.loadWatts(g) : G.COMPUTER_W + G.LOADS.beacon.watts;
    const delta = solar - used;
    $('[data-solar]').textContent = `${solar.toFixed(1)} W`;
    $('[data-draw]').textContent = `${used.toFixed(1)} W`;
    const power = $('[data-net-power]');
    power.textContent = `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta).toFixed(1)} W`;
    power.dataset.flow = delta > 0 ? 'charging' : delta < 0 ? 'drawing' : 'steady';
    $('[data-orbit]').textContent = g ? String(g.orbit) : '—';
    $('[data-orbits]').textContent = String(level.orbits);
    $('[data-battery]').textContent = g ? `${Math.round(charge * 100)}%` : `${Math.round(G.START_FRACTION * 100)}%`;
    $('[data-light]').textContent = !g ? '—' : g.safeMode ? 'Safe mode' : g.inContactWindow ? 'Station in view' : g.sunlit ? 'Sunlit' : 'Eclipse';
    $('[data-contacts]').textContent = g ? `${g.contacts}/${level.contacts}` : `0/${level.contacts}`;
    $('[data-photos]').textContent = g ? `${g.photos}/${level.photos}` : `0/${level.photos}`;
    const bar = $('[data-battery-bar]');
    bar.style.width = `${Math.round(charge * 100)}%`;
    bar.classList.toggle('low', charge < G.SAFE_FRACTION + 0.08);
    bar.classList.toggle('safe', !!(g && g.safeMode));
    $('[data-now]').textContent = g?.safeMode
      ? (charge >= G.SAFE_FRACTION + G.RECOVER_MARGIN ? 'Battery ready. Press Recover.' : 'Safe mode. Wait for sunlight to charge back to 25%.')
      : g && !g.ended
        ? (g.inContactWindow
          ? 'A ground station is in view. Hold the radio on until the contact counts.'
          : g.sunlit
            ? 'Sunlight. Use the camera for photos. Save the radio for contact.'
            : 'Eclipse. The panels are dark. Shed the 3 W radio.')
        : level.summary;
    for (const id of Object.keys(G.LOADS) as (keyof typeof G.LOADS)[]) {
      const btn = root.querySelector<HTMLButtonElement>(`[data-load="${id}"]`);
      if (!btn) continue;
      const on = !!(g && !g.safeMode && g.loads[id]);
      btn.setAttribute('aria-pressed', String(on));
      btn.disabled = !g || g.ended || g.safeMode || paused;
    }
    const rec = $('[data-recover]') as HTMLButtonElement;
    rec.hidden = !g?.safeMode || g.ended;
    rec.disabled = !g || !g.safeMode || g.ended || paused || g.batteryWh / G.BATTERY_WH < G.SAFE_FRACTION + G.RECOVER_MARGIN;
    const pauseBtn = $('[data-pause]') as HTMLButtonElement;
    pauseBtn.textContent = helpOpen ? 'Close help' : !running || !g || g.ended ? 'Start' : paused ? 'Resume' : 'Pause';
    pauseBtn.disabled = false;
    publish();
  }

  function draw() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const phase = g?.phase ?? 0;
    const sunlit = g ? g.sunlit : true;
    const charge = g ? g.batteryWh / G.BATTERY_WH : G.START_FRACTION;
    const cx = 320, cy = 225, R = 86, orbitR = 148;
    const ang = -Math.PI / 2 + phase * Math.PI * 2;
    const sx = cx + Math.cos(ang) * orbitR;
    const sy = cy + Math.sin(ang) * orbitR;
    const dayFrac = 1 - level.eclipse;
    const arc = (start: number, end: number, radius: number) => {
      const point = (fraction: number) => {
        const a = -Math.PI / 2 + fraction * Math.PI * 2;
        return `${(cx + Math.cos(a) * radius).toFixed(1)},${(cy + Math.sin(a) * radius).toFixed(1)}`;
      };
      return `M${point(start)} A${radius} ${radius} 0 ${end - start > .5 ? 1 : 0} 1 ${point(end)}`;
    };
    const flashOn = flash && (performance.now() - flash.t) < 280 && !reduced.matches;
    const flashFill = flash?.kind === 'ok' ? '#76e7a2' : flash?.kind === 'bad' ? '#ff7979' : '#ffd23f';
    const batColor = charge < G.SAFE_FRACTION ? '#ff7979' : charge < G.SAFE_FRACTION + 0.08 ? '#ffd23f' : '#76e7a2';
    const windows = (level.contactWindows ?? []).map((w, i) => {
      const a0 = -Math.PI / 2 + (w.phase - w.width / 2) * Math.PI * 2;
      const a1 = -Math.PI / 2 + (w.phase + w.width / 2) * Math.PI * 2;
      const done = (g?.contacts ?? 0) > i;
      const active = g?.inContactWindow && G.contactWindowAt(level, phase) === `${i}@${w.phase}`;
      const p0 = `${(cx + Math.cos(a0) * orbitR).toFixed(1)},${(cy + Math.sin(a0) * orbitR).toFixed(1)}`;
      const p1 = `${(cx + Math.cos(a1) * orbitR).toFixed(1)},${(cy + Math.sin(a1) * orbitR).toFixed(1)}`;
      const large = w.width > 0.5 ? 1 : 0;
      const color = done ? '#76e7a2' : active ? '#ffd23f' : '#a4c9ff';
      return `<path d="M${p0} A${orbitR} ${orbitR} 0 ${large} 1 ${p1}" fill="none" stroke="${color}" stroke-width="${active ? 8 : 5}" stroke-linecap="round" opacity="${done ? .45 : 1}"/>`;
    }).join('');
    const stars = [[40, 36], [90, 80], [130, 24], [200, 48], [510, 30], [560, 70], [600, 40], [80, 340], [540, 350], [480, 20], [20, 200], [620, 220]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#d6dcff" opacity=".55"/>`).join('');
    svg.innerHTML = `
      <defs>
        <radialGradient id="ktlo-skylight">
          <stop stop-color="#1d3f60"/><stop offset="1" stop-color="#071627"/>
        </radialGradient>
        <linearGradient id="ktlo-earth">
          <stop stop-color="#397cb1"/><stop offset=".62" stop-color="#214f7d"/><stop offset="1" stop-color="#112b46"/>
        </linearGradient>
        <clipPath id="ktlo-earth-limb"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
      </defs>
      <rect width="640" height="400" fill="url(#ktlo-skylight)"/>
      ${stars}
      ${flashOn ? `<rect width="640" height="400" fill="${flashFill}" opacity=".12"/>` : ''}
      <path d="${arc(0, dayFrac, orbitR)}" fill="none" stroke="#ffce6b" stroke-width="3"/>
      <path d="${arc(dayFrac, 1, orbitR)}" fill="none" stroke="#9eb6d7" stroke-width="3" stroke-dasharray="5 6"/>
      ${windows}
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#ktlo-earth)" />
      <g clip-path="url(#ktlo-earth-limb)" fill="none" stroke="#b6d9f8" opacity=".35" stroke-width="1">
        <ellipse cx="${cx}" cy="${cy}" rx="45" ry="${R}"/>
        <ellipse cx="${cx}" cy="${cy}" rx="70" ry="${R}"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="33"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="63"/>
        <line x1="${cx-86}" y1="${cy}" x2="${cx+86}" y2="${cy}"/>
      </g>
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#a4c9ff" stroke-width="1.5" opacity=".7"/>
      <g font-size="16" font-family="IBM Plex Mono, monospace" fill="#e9f2ff">
        <path d="M24 344h24" stroke="#ffce6b" stroke-width="3"/><text x="56" y="349">Sunlight</text>
        <path d="M24 367h24" stroke="#9eb6d7" stroke-width="3" stroke-dasharray="5 4"/><text x="56" y="372">Eclipse</text>
        ${level.contactWindows?.length ? '<path d="M454 367h24" stroke="#a4c9ff" stroke-width="5" stroke-linecap="round"/><text x="486" y="372">Contact</text>' : ''}
      </g>
      <g transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${(phase * 360).toFixed(1)})">
        <rect x="-11" y="-9" width="22" height="18" rx="2" fill="${sunlit ? '#fff' : '#9aa6d4'}"/>
        <rect x="-24" y="-7" width="12" height="14" fill="${sunlit ? '#ffd23f' : '#3a4a8a'}" stroke="#fff" stroke-width="1"/>
        <rect x="12" y="-7" width="12" height="14" fill="${sunlit ? '#ffd23f' : '#3a4a8a'}" stroke="#fff" stroke-width="1"/>
        <rect x="-9" y="10" width="18" height="3.5" fill="#183a31"/>
        <rect x="-9" y="10" width="${(18 * charge).toFixed(1)}" height="3.5" fill="${batColor}"/>
      </g>
      ${g?.inContactWindow && !g.safeMode ? `<text x="${cx}" y="36" text-anchor="middle" fill="#ffd23f" font-size="16" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">Station in view</text>` : ''}
      ${g?.safeMode ? `<text x="${cx}" y="36" text-anchor="middle" fill="#ff7979" font-size="16" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">Safe mode</text>` : ''}
    `;
  }

  function juice(g: Game) {
    if (wasSunlit !== null && g.sunlit !== wasSunlit) {
      if (g.sunlit) feel.sunlight(); else feel.eclipse();
    }
    wasSunlit = g.sunlit;
    if (g.inContactWindow && !wasWindow) { feel.window(); flash = { kind: 'warn', t: performance.now() }; announce('Station in view.'); }
    wasWindow = g.inContactWindow;
    if (g.contacts > lastContacts) { feel.contact(); flash = { kind: 'ok', t: performance.now() }; classroom?.sendEvent({ kind: 'contact', text: `Contact ${g.contacts}` }); }
    lastContacts = g.contacts;
    if (g.photos > lastPhotos) { feel.photo(); flash = { kind: 'ok', t: performance.now() }; classroom?.sendEvent({ kind: 'photo', text: `Photo ${g.photos}` }); }
    lastPhotos = g.photos;
    const fraction = g.batteryWh / G.BATTERY_WH;
    if (fraction >= G.SAFE_FRACTION + 0.10) wasLow = false;
    else if (fraction < G.SAFE_FRACTION + 0.08 && !wasLow && !g.safeMode) {
      wasLow = true;
      feel.low();
      announce(`Battery low. ${Math.round(fraction * 100)}% remaining.`);
    }
    if (g.safeMode && !wasSafe) { feel.safe(); flash = { kind: 'bad', t: performance.now() }; announce('Safe mode.'); }
    wasSafe = g.safeMode;
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      if (rustRound && engine) engine.step(game, dt);
      else G.step(game, {}, dt);
      if (game.ended) {
        running = false;
        setPlaying(false);
        recordStars(game);
        feel.stop();
        if (game.won) feel.success(); else feel.fail();
        setOverlay(endCard(game));
        announce(game.message);
      } else juice(game);
      paintHud();
      draw();
    } else if (flash && now - flash.t < 300) {
      draw();
    }
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => {
    if (!unlocked(i)) return;
    levelIndex = i; showIdle(); paintLevels();
  }));
  $('[data-pause]').addEventListener('click', () => {
    if (helpOpen) closeHelp();
    else if (!game || game.ended || !running) start();
    else if (paused) resume();
    else pause();
  });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-mute]').addEventListener('click', toggleSound);
  root.querySelectorAll<HTMLButtonElement>('[data-load]').forEach(btn => btn.addEventListener('click', () => {
    toggleLoad(btn.dataset.load as keyof typeof G.LOADS);
  }));
  $('[data-recover]').addEventListener('click', recover);
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start' || act === 'restart') start();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') {
      if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1;
      paintLevels(); showIdle(); start();
    }
  });
  window.addEventListener('keydown', ev => {
    if (!useGameShortcut(ev, root)) return;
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
    } else if (key === 'm' || key === 'M') {
      ev.preventDefault();
      if (!ev.repeat) toggleSound();
    } else if (!ev.repeat) {
      if (key === '1') toggleLoad('beacon');
      else if (key === '2') toggleLoad('radio');
      else if (key === '3') toggleLoad('camera');
      else if (key === 'r' || key === 'R') recover();
    }
  });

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
      battery: g ? g.batteryWh / G.BATTERY_WH : G.START_FRACTION,
      sunlit: g ? !!g.sunlit : true,
      safe: !!(g && g.safeMode),
      beacon: !!(g && g.loads.beacon),
      radio: !!(g && g.loads.radio),
      camera: !!(g && g.loads.camera),
      contact: !!(g && g.inContactWindow),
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
    const board = page.querySelector('[data-class-board]');
    const total = page.querySelector('[data-class-total]');
    const feedEl = page.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => s.level === local.level);
    const { shooting: first, relaying: second, paired } = G.crewGoal(crew);
    const result = page.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'One station is shooting, another is relaying over a ground station.' : `Same mission: ${crew.length} station${crew.length === 1 ? '' : 's'}. Camera in sunlight: ${first.length}. Radio on in a contact window: ${second.length}.`)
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
    if (next === 'missions' && mode === 'missions') {
      root.dataset.levels = root.dataset.levels === '1' ? '0' : '1';
      return;
    }
    mode = next;
    root.dataset.levels = next === 'missions' ? '0' : '0';
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)));
    const live = root.querySelector<HTMLElement>('[data-live]');
    const panel = page.querySelector<HTMLElement>('[data-class-panel]');
    if (live) live.hidden = mode !== 'live';
    if (panel) panel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintMute();
  paintLevels();
  showIdle();
  requestAnimationFrame(tick);
}
