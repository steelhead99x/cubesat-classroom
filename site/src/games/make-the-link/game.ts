import { useGameShortcut } from '../keyboard';
// Make the Link: drawing, input and the pass loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { patch } from '../patches.mjs';
import { createFeel } from './feel';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-mtl]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const bestKey = 'make-the-link:best';
  const howtoKey = 'make-the-link:how-to-seen';
  const feel = createFeel('make-the-link:muted');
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
  let lastPackets = 0, wasLinked = false, flash: { kind: string; t: number } | null = null;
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
  const seenHowto = () => { try { return localStorage.getItem(howtoKey) === '1'; } catch { return false; } };
  const markHowto = () => { try { localStorage.setItem(howtoKey, '1'); } catch { /* private mode */ } };
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const helpCard = () => `<div class="card"><h3>How to play</h3><ul class="steps">${STEPS.map((s, i) => `<li><strong>${i + 1}. ${s.title}</strong> ${s.text}</li>`).join('')}</ul><div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  const idleCard = () => {
    const level = G.LEVELS[levelIndex];
    return `<div class="card">${patch('link', 'Make the Link')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <p>Drag the sky or use the arrow keys to track the satellite. The dish is a 12° beam; the dipole is wide and weaker.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const pauseCard = () => `<div class="card"><h3>Paused</h3><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Pass complete' : 'Pass over'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button></div></div>`;
  };
  function showIdle() { running = false; paused = false; helpOpen = false; game = null; root.dataset.playing = '0'; setOverlay(idleCard()); paintHud(); draw(); }
  function start() {
    markHowto(); keys.clear(); helpOpen = false; paused = false;
    game = G.createGame(G.LEVELS[levelIndex]);
    running = true; last = performance.now(); lastPackets = 0; wasLinked = false; flash = null;
    root.dataset.playing = '1'; root.dataset.levels = '0';
    setOverlay(null); feel.unlock();
    announce(`Started ${G.LEVELS[levelIndex].name}. Track the satellite as it rises.`);
    paintHud(); draw();
  }
  function pause() { if (!running || !game || game.ended) return; keys.clear(); paused = true; setOverlay(pauseCard()); announce('Paused.'); paintHud(); }
  function resume() { if (!game || game.ended) return; paused = false; last = performance.now(); setOverlay(null); announce('Resumed.'); paintHud(); }
  function openHelp() { afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; keys.clear(); if (running && game && !game.ended) paused = true; setOverlay(helpCard()); paintHud(); }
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
  function fmt(n: number, digits = 1) { return (Math.round(n * 10 ** digits) / 10 ** digits).toFixed(digits); }
  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    $('[data-range]').textContent = g ? `${Math.round(g.rangeKm)} km` : '—';
    $('[data-snr]').textContent = g ? `${fmt(g.snrDb, 1)} dB` : '—';
    $('[data-packets]').textContent = g ? `${g.packets}/${level.packets}` : `0/${level.packets}`;
    $('[data-link]').textContent = !g ? '—' : g.linked ? 'Link closed' : 'No link';
    $('[data-now]').textContent = g && !g.ended
      ? (g.linked
        ? `Link closed at ${fmt(g.snrDb, 1)} dB SNR. Off boresight ${fmt(g.offDeg, 0)}°.`
        : `No link. Off boresight ${fmt(g.offDeg, 0)}°. Drag the sky to track, or try more power or a slower rate.`)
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
    ($('[data-pause]') as HTMLButtonElement).textContent = helpOpen ? 'Close help' : !running || !g || g.ended ? 'Start' : paused ? 'Resume' : 'Pause';
    publish();
  }

  function draw() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const phase = g?.phase ?? 0;
    const linked = !!g?.linked;
    const sat = g ? g.satDeg : G.satAngle(phase);
    const aim = g ? g.aim : -90;
    const ant = G.ANTENNAS[(g?.antenna ?? level.antenna) as keyof typeof G.ANTENNAS];
    const beam = ant.beamDeg;
    const x = G.skyX(sat);
    const lift = 1 - (sat / 90) ** 2;
    const y = 300 - 190 * lift;
    const gx = 320, gy = 348;
    const aimX = G.skyX(aim);
    const aimLift = 1 - (Math.max(-90, Math.min(90, aim)) / 90) ** 2;
    const aimY = 300 - 190 * Math.max(0, aimLift);
    const flashOn = flash && (performance.now() - flash.t) < 220 && !reduced.matches;
    const half = beam / 2;
    const left = Math.max(-100, aim - half), right = Math.min(100, aim + half);
    const lx = G.skyX(left);
    const rx = G.skyX(right);
    const lLift = 1 - (Math.max(-90, Math.min(90, left)) / 90) ** 2;
    const rLift = 1 - (Math.max(-90, Math.min(90, right)) / 90) ** 2;
    const ly = 300 - 190 * Math.max(0, lLift);
    const ry = 300 - 190 * Math.max(0, rLift);
    const beamColor = linked ? '#76e7a2' : '#ffd23f';
    svg.innerHTML = `
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1a2a6e"/>
          <stop offset="1" stop-color="#070b28"/>
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#sky)"/>
      ${flashOn ? `<rect width="640" height="400" fill="${linked ? '#76e7a2' : '#ffd23f'}" opacity=".14"/>` : ''}
      <path d="M20 300 Q320 70 620 300" fill="none" stroke="#2b3a85" stroke-width="2" stroke-dasharray="5 8"/>
      <polygon points="${gx},${gy} ${lx.toFixed(1)},${ly.toFixed(1)} ${rx.toFixed(1)},${ry.toFixed(1)}" fill="${beamColor}" opacity="${linked ? 0.22 : 0.12}"/>
      <line x1="${gx}" y1="${gy}" x2="${aimX.toFixed(1)}" y2="${aimY.toFixed(1)}" stroke="${beamColor}" stroke-width="2"/>
      <ellipse cx="320" cy="430" rx="340" ry="110" fill="#14233f"/>
      <path d="M0 300h640" stroke="#ea0303" stroke-width="2"/>
      <g transform="translate(${gx} ${gy})">
        <path d="M-16 8 L16 8 L4 -14 L-4 -14 Z" fill="#fff"/>
        <rect x="-3" y="8" width="6" height="16" fill="#c8d0f0"/>
      </g>
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(sat * 0.3).toFixed(1)})">
        <rect x="-10" y="-8" width="20" height="16" rx="2" fill="${linked ? '#fff' : '#9aa6d4'}"/>
        <rect x="-22" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="12" y="-6" width="10" height="12" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
      </g>
      ${g?.linked ? `<text x="320" y="36" text-anchor="middle" fill="#76e7a2" font-size="16" font-family="IBM Plex Sans, ui-sans-serif, sans-serif" font-weight="700">Link closed</text>` : ''}
    `;
  }

  function aimFromEvent(ev: PointerEvent) {
    if (!game || game.ended) return;
    // Client px -> SVG units (inverse screen CTM), then the inverse of the drawing transform.
    const ctm = svg.getScreenCTM();
    const inv = ctm && G.invertMatrix(ctm);
    if (!inv) return;
    const p = G.applyMatrix(inv, ev.clientX, ev.clientY);
    G.setAim(game, G.aimFromSkyX(p.x));
    paintHud(); draw();
  }

  function juice(g: Game) {
    if (g.packets > lastPackets) { feel.contact(); flash = { kind: 'ok', t: performance.now() }; classroom?.sendEvent({ kind: 'packet', text: `Packet ${g.packets}` }); }
    lastPackets = g.packets;
    if (g.linked && !wasLinked) { feel.sunlight(); announce('Link closed.'); }
    if (!g.linked && wasLinked) { feel.warn(); }
    wasLinked = g.linked;
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      const dir = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) + (keys.has('ArrowLeft') || keys.has('a') ? -1 : 0);
      if (dir) G.slewAim(game, dir, dt);
      G.step(game, {}, dt);
      juice(game);
      if (game.ended) {
        running = false; root.dataset.playing = '0';
        recordStars(game);
        if (game.won) feel.success(); else feel.fail();
        setOverlay(endCard(game)); announce(game.message);
      }
      paintHud(); draw();
    } else if (flash && now - flash.t < 260) draw();
    requestAnimationFrame(tick);
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  const muteBtn = root.querySelector('[data-mute]');
  if (muteBtn) muteBtn.addEventListener('click', () => { feel.setMuted(!feel.muted); paintMute(); });
  root.querySelectorAll<HTMLButtonElement>('[data-power]').forEach(btn => btn.addEventListener('click', () => { if (!game || game.ended) return; G.setPower(game, Number(btn.getAttribute('data-power'))); feel.tap(); paintHud(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach(btn => btn.addEventListener('click', () => { if (!game || game.ended) return; G.setRate(game, Number(btn.getAttribute('data-rate'))); feel.tap(); paintHud(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-antenna]').forEach(btn => btn.addEventListener('click', () => { if (!game || game.ended) return; G.setAntenna(game, btn.getAttribute('data-antenna') ?? ''); feel.tap(); paintHud(); }));
  svg.style.touchAction = 'none';
  svg.addEventListener('pointerdown', ev => { ev.preventDefault(); try { svg.setPointerCapture(ev.pointerId); } catch { /* pointer already gone */ } aimFromEvent(ev); });
  svg.addEventListener('pointermove', ev => { if (ev.buttons) aimFromEvent(ev); });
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
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (running && !paused && ['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(key)) { keys.add(key); ev.preventDefault(); }
    if (key === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (key === 'p' || key === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (key === '?' || key === 'h') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (key === 'm') { ev.preventDefault(); feel.setMuted(!feel.muted); paintMute(); }
    else if (game && !game.ended) {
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
  window.addEventListener('keyup', ev => { keys.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key); });
  window.addEventListener('blur', () => keys.clear());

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
      rangeKm: g ? g.rangeKm : level.farKm,
      power: g ? g.power : 20,
      rate: g ? g.rate : 9600,
      antenna: String(g ? g.antenna : level.antenna),
      prDbm: g ? g.prDbm : 0,
      snrDb: g ? g.snrDb : 0,
      linked: !!(g && g.linked),
      packets: g ? g.packets : 0,
      aim: g ? g.aim : -90,
      offDeg: g ? g.offDeg : 0,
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
    const first = crew.filter(s => s.linked && s.rate < 9600);
    const second = crew.filter(s => s.linked && s.rate === 9600);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = classPanel?.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Two links are up on the same pass: one slower than 9600 bit/s, one at 9600.' : `Same mission: ${crew.length} station${crew.length === 1 ? '' : 's'}. Slower than 9600: ${first.length}. At 9600: ${second.length}.`)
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
  paintLevels();
  showIdle();
  requestAnimationFrame(tick);
}
