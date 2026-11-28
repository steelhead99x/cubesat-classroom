// Read the Beacon: drawing, input and the level loop. The rules are in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-rtb]');
if (root) init(root);

function hex2(n: number) { return n.toString(16).padStart(2, '0').toUpperCase(); }
function hex1(n: number) { return n.toString(16).toUpperCase(); }

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const svg = $<SVGSVGElement>('svg[data-stage]');
  const bestKey = 'read-the-beacon:best';
  const howtoKey = 'read-the-beacon:how-to-seen';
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

  let levelIndex = 0, game: Game | null = null, running = false, paused = false, helpOpen = false, afterHelp: string | null = null, selected = 0;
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
    return `<div class="card">${patch('beacon', 'Read the Beacon')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <p>A 7-byte desk-model beacon. Trust a frame only when its CRC-8 check passes.</p>
      <div class="row"><button type="button" class="go" data-act="start">Start</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  const pauseCard = () => `<div class="card"><h3>Paused</h3><p>The pass is on hold. The current frame stays as it is.</p><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card"><h3>${g.won ? 'Pass complete' : 'Pass over'}</h3>${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next && g.won ? 'next' : 'restart'}">${next && g.won ? 'Next level' : 'Try again'}</button><button type="button" data-act="help">How to play</button></div></div>`;
  };
  function showIdle() { running = false; paused = false; helpOpen = false; game = null; selected = 0; setOverlay(seenHowto() ? idleCard() : helpCard()); if (!seenHowto()) helpOpen = true; paintHud(); draw(); }
  function start() { markHowto(); helpOpen = false; paused = false; game = G.createGame(G.LEVELS[levelIndex], (Math.random() * 2 ** 31) | 0); running = true; selected = 0; setOverlay(null); announce(`Started ${G.LEVELS[levelIndex].name}.`); paintHud(); draw(); }
  function pause() { if (!running || !game || game.ended) return; paused = true; setOverlay(pauseCard()); announce('Paused.'); }
  function resume() { if (!game || game.ended) return; paused = false; setOverlay(null); announce('Resumed.'); }
  function openHelp() { afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; if (running && game && !game.ended) paused = true; setOverlay(helpCard()); }
  function closeHelp() { helpOpen = false; markHowto(); if (afterHelp) { setOverlay(afterHelp); afterHelp = null; return; } if (!game) { setOverlay(idleCard()); return; } if (game.ended) { setOverlay(endCard(game)); return; } resume(); }
  function recordStars(g: Game) {
    if (!g.won) return;
    const s = G.starsFor(g);
    if (s > (best[g.level.id] ?? 0)) { best[g.level.id] = s; try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ } }
    paintLevels();
  }
  function afterMove() {
    if (!game) return;
    paintHud(); draw();
    if (game.ended) { running = false; recordStars(game); setOverlay(endCard(game)); announce(game.message); }
  }

  function flagsText(f: { eclipse: boolean; safeMode: boolean; radio: boolean; photo: boolean }) {
    const on = [f.eclipse && 'eclipse', f.safeMode && 'safe mode', f.radio && 'radio', f.photo && 'photo'].filter(Boolean);
    return on.length ? on.join(', ') : 'none';
  }

  function paintHud() {
    const g = game, level = g?.level ?? G.LEVELS[levelIndex];
    const read = g ? G.currentDecode(g) : null;
    $('[data-frame]').textContent = g ? `${g.index + 1}/${level.frames}` : '—';
    $('[data-got]').textContent = g ? `${g.accepted.length}/${level.need}` : `0/${level.need}`;
    $('[data-retran]').textContent = g ? String(g.retranLeft) : String(level.retran);
    $('[data-crc]').textContent = !read ? '—' : read.ok ? 'Pass' : 'Fail';
    $('[data-now]').textContent = g && !g.ended
      ? (read?.ok ? 'CRC passed. Read the fields, then press Accept.' : (g.retranLeft > 0 ? 'CRC failed. Retransmit, or repair a nibble.' : 'CRC failed. Repair a nibble, or skip this frame.'))
      : level.summary;
    $('[data-seq]').textContent = read?.ok ? String(read.seq) : '—';
    $('[data-temp]').textContent = read?.ok ? `${read.tempC} °C` : '—';
    $('[data-volts]').textContent = read?.ok ? `${read.volts.toFixed(1)} V` : '—';
    $('[data-flags]').textContent = read?.ok ? flagsText(read.flags) : '—';
    const bar = $('[data-crc-bar]');
    bar.style.width = read?.ok ? '100%' : read ? '35%' : '0';
    bar.classList.toggle('ok', !!(read && read.ok));
    const nibbles = $('[data-nibbles]');
    const bytes = g ? [...g.current] : Array(G.FRAME_LEN).fill(0);
    const labels = ['SYNC', 'SEQ', 'TEMP', 'VOLT', 'FLAG', 'AUX', 'CRC'];
    nibbles.innerHTML = bytes.map((b, i) => {
      const hi = (b >> 4) & 0x0f, lo = b & 0x0f;
      const a = i * 2, c = a + 1;
      return `<div class="byte"><span class="byte-label">${labels[i]}</span><div>
        <button type="button" data-nibble="${a}" aria-pressed="${selected === a}" aria-label="${labels[i]} high nibble ${hex1(hi)}" ${!g || g.ended ? 'disabled' : ''}>${hex1(hi)}</button>
        <button type="button" data-nibble="${c}" aria-pressed="${selected === c}" aria-label="${labels[i]} low nibble ${hex1(lo)}" ${!g || g.ended ? 'disabled' : ''}>${hex1(lo)}</button>
      </div></div>`;
    }).join('');
    nibbles.querySelectorAll<HTMLButtonElement>('[data-nibble]').forEach(btn => btn.addEventListener('click', () => {
      selected = Number(btn.getAttribute('data-nibble'));
      paintHud();
    }));
    ($('[data-accept]') as HTMLButtonElement).disabled = !g || g.ended || !read?.ok;
    ($('[data-retransmit]') as HTMLButtonElement).disabled = !g || g.ended || !read || read.ok || g.retranLeft <= 0;
    ($('[data-skip]') as HTMLButtonElement).disabled = !g || g.ended;
    root.querySelectorAll<HTMLButtonElement>('[data-hex]').forEach(btn => { btn.disabled = !g || g.ended; });
    ($('[data-pause]') as HTMLButtonElement).textContent = running && !paused && g && !g.ended ? 'Pause' : 'Start';
    publish();

  }

  function draw() {
    const g = game;
    const read = g ? G.currentDecode(g) : null;
    const ok = !!read?.ok;
    const beam = ok ? '#76e7a2' : g ? '#ff7979' : '#3a4a8a';
    const hex = g ? [...g.current].map(hex2).join(' ') : '— — — — — — —';
    svg.innerHTML = `
      <rect width="640" height="400" fill="#070b28"/>
      <ellipse cx="320" cy="400" rx="280" ry="90" fill="#1d2a6b"/>
      <path d="M20 300h600" stroke="#ea0303" stroke-width="2"/>
      <g transform="translate(160 160)">
        <rect x="-16" y="-12" width="32" height="24" rx="2" fill="#fff"/>
        <rect x="-32" y="-10" width="14" height="20" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
        <rect x="18" y="-10" width="14" height="20" fill="#a4c9ff" stroke="#fff" stroke-width="1"/>
      </g>
      <path d="M190 160 L420 200" fill="none" stroke="${beam}" stroke-width="3" stroke-dasharray="8 8"/>
      <g transform="translate(470 210)">
        <path d="M-28 16a36 22 0 0 0 48-18z" fill="#fff"/>
        <path d="M12 -8l14-16" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      </g>
      <rect x="48" y="300" width="544" height="70" rx="10" fill="#121a46" stroke="#2b3a85"/>
      <rect x="48" y="316" width="4" height="38" rx="2" fill="${ok ? '#76e7a2' : '#ffc467'}"/>
      <text x="64" y="330" fill="#a4c9ff" font-size="14" font-family="IBM Plex Mono, ui-monospace, monospace">FRAME ${g ? g.index + 1 : '–'}</text>
      <text x="64" y="356" fill="${ok ? '#76e7a2' : '#e8ecff'}" font-size="22" font-family="IBM Plex Mono, ui-monospace, monospace">${hex}</text>
    `;
  }

  function writeNibble(value: number) {
    if (!game || game.ended) return;
    G.repairNibble(game, selected, value);
    afterMove();
  }

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; showIdle(); paintLevels(); }));
  $('[data-pause]').addEventListener('click', () => { if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-accept]').addEventListener('click', () => { if (game && !game.ended) { G.accept(game); afterMove(); } });
  $('[data-retransmit]').addEventListener('click', () => { if (game && !game.ended) { G.retransmit(game); afterMove(); } });
  $('[data-skip]').addEventListener('click', () => { if (game && !game.ended) { G.skipFrame(game); afterMove(); } });
  root.querySelectorAll<HTMLButtonElement>('[data-hex]').forEach(btn => btn.addEventListener('click', () => writeNibble(parseInt(btn.getAttribute('data-hex') ?? '0', 16))));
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
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); else if (game && G.currentDecode(game).ok) { G.accept(game); afterMove(); } }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (!game || game.ended || paused || helpOpen) return;
    else if (k === 'r' || k === 'R') { ev.preventDefault(); G.retransmit(game); afterMove(); }
    else if (k === 'k' || k === 'K') { ev.preventDefault(); G.skipFrame(game); afterMove(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); selected = (selected + 13) % 14; paintHud(); }
    else if (k === 'ArrowRight') { ev.preventDefault(); selected = (selected + 1) % 14; paintHud(); }
    else if (/^[0-9a-fA-F]$/.test(k)) { ev.preventDefault(); writeNibble(parseInt(k, 16)); }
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
    const decoded = g ? G.currentDecode(g) : null;
    return {
      level: level.id ?? level.name,
      seq: decoded && Number.isFinite(decoded.seq) ? decoded.seq : (g ? g.index : 0),
      crc: !!(decoded && decoded.ok),
      accepted: g ? g.accepted.length : 0,
      retranLeft: g ? g.retranLeft : 0,
      tempC: decoded && Number.isFinite(decoded.tempC) ? decoded.tempC : 0,
      volts: decoded && Number.isFinite(decoded.volts) ? decoded.volts : 0,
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
    const crew = [local, ...peers.values()].filter(s => s.level === local.level && s.seq === local.seq);
    const first = crew.filter(s => !s.crc);
    const second = crew.filter(s => s.crc);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = root.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'Team goal met!' : `Same mission: ${crew.length} station(s). First role: ${first.length} · second role: ${second.length}`)
      : 'Join the live class to try the team goal.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: frame ${s.seq} ${s.crc ? 'CRC pass' : 'CRC fail'} · accepted ${s.accepted}`;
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
