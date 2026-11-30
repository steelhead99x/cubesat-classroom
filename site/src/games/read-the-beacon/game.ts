import { useGameShortcut } from '../keyboard';
// Read the Beacon: a timed downlink pass. Rules live in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';
import { flashGuard } from '../flash-guard.mjs';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-rtb]');
if (root) init(root);

function hex2(n: number) { return n.toString(16).padStart(2, '0').toUpperCase(); }

function makeSound(key: string) {
  let ctx: AudioContext | null = null;
  let muted = true;
  try { muted = localStorage.getItem(key) !== '0'; } catch { /* private mode */ }
  const ensure = () => {
    if (muted) return null;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  };
  const tone = (freq: number, dur: number, type: OscillatorType, gain = 0.045, slide = 0) => {
    const ac = ensure(); if (!ac) return;
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
  };
  return {
    get muted() { return muted; },
    setMuted(v: boolean) {
      muted = v;
      try { localStorage.setItem(key, muted ? '1' : '0'); } catch { /* private mode */ }
      if (!muted) ensure();
    },
    keep() { tone(880, 0.09, 'square', 0.04); tone(1320, 0.12, 'square', 0.025); },
    drop() { tone(240, 0.14, 'sawtooth', 0.05, -80); },
    miss() { tone(160, 0.2, 'triangle', 0.04, -60); },
    fail() { tone(140, 0.28, 'sawtooth', 0.05, -70); },
    win() { tone(523, 0.12, 'square', 0.04); setTimeout(() => tone(659, 0.12, 'square', 0.04), 90); setTimeout(() => tone(784, 0.18, 'square', 0.045), 180); },
    repeat() { tone(440, 0.08, 'triangle', 0.035); tone(660, 0.1, 'triangle', 0.03); },
    tick() { tone(1900, 0.02, 'square', 0.012); },
  };
}

const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptic */ } };

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const canvas = $<HTMLCanvasElement>('canvas[data-stage]');
  const ctx = canvas.getContext('2d')!;
  const sound = makeSound('read-the-beacon:muted');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Full-screen washes: at most three a second, none with reduced motion (WCAG 2.3.1).
  const mayFlash = flashGuard();
  const washWith = (color: string, a: number) => { if (mayFlash(performance.now(), reduced.matches)) flash = { color, a }; };
  const bestKey = 'read-the-beacon:best';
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

  let levelIndex = 0, game: Game | null = null, running = false, paused = false, helpOpen = false;
  let raf = 0, lastTs = 0, shake = 0, flash: { color: string; a: number } | null = null;
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const announce = (t: string) => { statusLine.textContent = t; };
  const unlocked = (i: number) => i === 0 || (best[G.LEVELS[i - 1].id] ?? 0) >= 1;
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock; b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : (s ? '★'.repeat(s) + '☆'.repeat(3 - s) : '');
      b.setAttribute('aria-label', `Level ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
    });
  }
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const helpCard = () => `<div class="card"><h3>How to play</h3><ul class="steps">${STEPS.map((s, i) => `<li><span class="pic">${icon(s.pic, 22)}</span><strong>${i + 1}. ${s.title}</strong><span>${s.text}</span></li>`).join('')}</ul><div class="row"><button type="button" class="go" data-act="close-help">Back to the pass</button></div></div>`;
  const idleCard = () => {
    const level = G.LEVELS[levelIndex];
    return `<div class="card slim">${patch('beacon', 'Read the Beacon')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
      <div class="row"><button type="button" class="go" data-act="start">Start the pass</button></div></div>`;
  };
  const pauseCard = () => `<div class="card slim"><h3>Paused</h3><p>The satellite is still above the horizon when you resume.</p><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="card slim"><h3>${g.won ? 'Pass logged' : 'Loss of signal'}</h3>
      ${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p><p class="score">${g.score} points</p>` : ''}<p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next ? 'next' : 'restart'}">${next ? 'Next pass' : 'Try again'}</button><button type="button" data-act="restart">Same pass again</button></div></div>`;
  };

  function paintMute() {
    const btn = root.querySelector<HTMLButtonElement>('[data-mute]');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(!sound.muted));
    btn.setAttribute('aria-label', sound.muted ? 'Sound is off' : 'Sound is on');
    btn.title = sound.muted ? 'Sound off' : 'Sound on';
    btn.innerHTML = icon(sound.muted ? 'sound-off' : 'sound-on', 18);
  }

  function paintHud() {
    const g = game;
    const frame = g ? G.currentFrame(g) : null;
    const read = frame ? G.decodeFrame(frame.heard) : null;
    const set = (sel: string, v: string) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
    const level = G.LEVELS[levelIndex];
    const shown = g ? `${g.source.filter(f => f.call === 'keep' || f.call === 'drop' || f.call === 'miss').length}/${level.frames}` : `0/${level.frames}`;
    set('[data-frame]', shown);
    set('[data-got]', g ? `${g.accepted.length}/${level.need}` : `0/${level.need}`);
    set('[data-retran]', String(g ? g.retranLeft : level.retran));
    set('[data-score]', g ? String(g.score) : '0');
    const crcEl = root.querySelector('[data-crc]');
    const bar = root.querySelector<HTMLElement>('[data-crc-bar]');
    if (level.showCrc && read) {
      set('[data-crc]', read.ok ? 'Pass' : 'Fail');
      if (crcEl) crcEl.className = read.ok ? 'ok' : 'bad';
      if (bar) bar.style.width = read.ok ? '100%' : '22%';
    } else {
      set('[data-crc]', frame ? 'Judge it' : '—');
      if (crcEl) crcEl.className = '';
      if (bar) bar.style.width = frame ? `${Math.round((1 - G.windowProgress(g!)) * 100)}%` : '0%';
    }
    set('[data-seq]', read ? String(read.ok ? read.seq : '?') : '—');
    set('[data-temp]', read && read.ok ? `${read.tempC} °C` : (frame ? '—' : '—'));
    set('[data-volts]', read && read.ok ? `${read.volts.toFixed(1)} V` : '—');
    const flags = read && read.ok ? Object.entries(read.flags).filter(([, v]) => v).map(([k]) => k).join(', ') : '—';
    set('[data-flags]', flags || 'none');
    const bits = root.querySelector('[data-bits]');
    if (bits) bits.textContent = frame ? [...frame.heard].map(hex2).join(' ') : 'waiting for lock';
    const now = root.querySelector('[data-now]');
    if (now) {
      if (!g || !running) now.textContent = 'Press Start. Frames will stream while the satellite is in view.';
      else if (g.ended) now.textContent = g.message;
      else if (!frame) now.textContent = 'Waiting for the next frame…';
      else if (level.showCrc) now.textContent = read && read.ok ? 'CRC passed. Keep it if the fields look sane.' : 'CRC failed. Drop it, or spend a repeat.';
      else now.textContent = 'No CRC hint on this pass. Keep or drop before the window closes.';
    }
    const keepBtn = root.querySelector<HTMLButtonElement>('[data-keep]');
    const dropBtn = root.querySelector<HTMLButtonElement>('[data-drop]');
    const retBtn = root.querySelector<HTMLButtonElement>('[data-retransmit]');
    const live = running && g && !g.ended && !paused && !helpOpen && !!frame;
    if (keepBtn) keepBtn.disabled = !live;
    if (dropBtn) dropBtn.disabled = !live;
    if (retBtn) retBtn.disabled = !live || !g || g.retranLeft <= 0 || !!(read && read.ok);
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-pause]');
    if (pauseBtn) pauseBtn.textContent = helpOpen ? 'Close help' : !running || (g && g.ended) ? 'Start' : paused ? 'Resume' : 'Pause';
    paintMute();
  }

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function draw() {
    sizeCanvas();
    const w = canvas.width, h = canvas.height;
    const g = game;
    const t = g ? g.t : performance.now();
    const pass = g ? G.passProgress(g) : ((t / 18000) % 1);
    const motion = reduced.matches ? 0 : 1;
    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake * 4, (Math.random() - 0.5) * shake * 3);
      shake *= 0.82;
    }
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#02010a');
    sky.addColorStop(0.55, '#0a1650');
    sky.addColorStop(0.78, '#1a2a4a');
    sky.addColorStop(1, '#0b3a22');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    // stars
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97 + 13) % 200) / 200 * w;
      const y = ((i * 53 + 7) % 120) / 180 * h * 0.55;
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    // earth limb
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 1.35, w * 0.85, h * 0.7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0d4a2c'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 1.35, w * 0.85, h * 0.7, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(80,200,140,.35)'; ctx.lineWidth = 3; ctx.stroke();

    // pass path
    const satX = w * (-0.05 + 1.1 * pass);
    const satY = h * (0.22 + 0.08 * Math.sin(pass * Math.PI));
    ctx.strokeStyle = 'rgba(255,210,63,.35)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * -0.05, h * 0.22); ctx.quadraticCurveTo(w * 0.5, h * 0.1, w * 1.05, h * 0.3); ctx.stroke();
    ctx.setLineDash([]);

    // dish
    const dishX = w * 0.5, dishY = h * 0.82;
    ctx.save();
    ctx.translate(dishX, dishY);
    const aim = Math.atan2(satY - dishY, satX - dishX);
    ctx.rotate(aim + Math.PI / 2);
    ctx.fillStyle = '#c5d0e8';
    ctx.beginPath(); ctx.ellipse(0, 0, 22 * w / 640, 10 * h / 400, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa6c2';
    ctx.fillRect(-2 * w / 640, 0, 4 * w / 640, 18 * h / 400);
    ctx.restore();
    // beam
    ctx.strokeStyle = 'rgba(120,255,170,.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(dishX, dishY - 8); ctx.lineTo(satX, satY); ctx.stroke();

    // satellite
    ctx.save();
    ctx.translate(satX, satY);
    ctx.fillStyle = '#dce6ff';
    ctx.fillRect(-10, -6, 20, 12);
    ctx.fillStyle = '#7ec8ff';
    ctx.fillRect(-22, -5, 10, 10);
    ctx.fillRect(12, -5, 10, 10);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();

    // bitstream
    const frame = g && running ? G.currentFrame(g) : null;
    const bitsY = h * 0.48;
    ctx.fillStyle = 'rgba(4,10,28,.72)';
    ctx.fillRect(0, bitsY - 28 * h / 400, w, 56 * h / 400);
    if (frame) {
      const bytes = [...frame.heard];
      const prog = G.windowProgress(g!);
      const noise = g!.level.noise;
      const read = G.decodeFrame(frame.heard);
      for (let i = 0; i < bytes.length; i++) {
        const x = w * (0.08 + i * 0.12);
        const jitter = noise * motion * Math.sin(t / 80 + i) * 6;
        ctx.font = `${Math.round(22 * w / 640)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = read.ok || !g!.level.showCrc ? '#9fffbf' : '#ff8a7a';
        if (noise > 0.15 && Math.random() < noise * 0.25) ctx.fillStyle = '#ffe08a';
        ctx.fillText(hex2(bytes[i]), x, bitsY + 8 * h / 400 + jitter);
        ctx.font = `${Math.round(9 * w / 640)}px ui-monospace, monospace`;
        ctx.fillStyle = 'rgba(200,210,255,.55)';
        ctx.fillText(['SYNC','SEQ','TEMP','VOLT','FLAG','AUX','CRC'][i], x, bitsY - 16 * h / 400);
      }
      // window ring
      ctx.strokeStyle = prog > 0.7 ? '#ff8a7a' : '#ffd23f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w * 0.92, bitsY, 16 * w / 640, -Math.PI / 2, -Math.PI / 2 + (1 - prog) * Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(200,210,255,.55)';
      ctx.font = `${Math.round(16 * w / 640)}px ui-sans-serif, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(g && running && !g.ended ? 'Gap in the pass' : 'Waiting for the first frame', w / 2, bitsY + 6);
    }

    // pass bar
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, 6);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(w * 0.08, h * 0.08, w * 0.84 * pass, 6);

    if (flash) {
      ctx.fillStyle = flash.color.replace('ALP', String(flash.a));
      ctx.fillRect(0, 0, w, h);
      flash.a *= 0.84;
      if (flash.a < 0.03) flash = null;
    }
    ctx.restore();
  }

  function loop(ts: number) {
    raf = requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (running && game && !paused && !game.ended && !helpOpen) {
      const before = game.missed;
      const idx = G.currentIndex(game);
      G.tick(game, dt);
      if (game.missed > before) { sound.miss(); buzz(18); shake = 1; washWith('rgba(255,80,60,ALP)', 0.28); }
      if (G.currentIndex(game) !== idx && G.currentFrame(game)) sound.tick();
      if (game.ended) finish();
      publish();
    }
    paintHud();
    draw();
  }

  function saveBest(g: Game) {
    const prev = best[g.level.id] ?? 0;
    const s = G.starsFor(g);
    if (s > prev) {
      best[g.level.id] = s;
      try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ }
    }
    paintLevels();
  }

  function finish() {
    if (!game) return;
    if (game.won) sound.win(); else sound.fail();
    if (!game.won) buzz(35);
    saveBest(game);
    setOverlay(endCard(game));
    announce(game.message);
    publish(true);
    if (mode === 'live' && classroom) classroom.sendEvent({ kind: game.won ? 'logged' : 'lost', text: game.message });
  }

  let livePass: number | null = null;

  function start() {
    const level = G.LEVELS[levelIndex];
    livePass = mode === 'live' ? Math.floor((Date.now() + (classroom?.clockOffset ?? 0)) / 120_000) : null;
    game = G.createGame(level, livePass ?? ((Math.random() * 0xffff) | 0));
    running = true; paused = false; helpOpen = false; lastTs = 0;
    setOverlay(null);
    announce(`Pass started: ${level.name}. Keep good frames, drop bad ones.`);
    paintHud();
    publish(true);
  }
  function pause() {
    if (!running || !game || game.ended) return;
    paused = true; setOverlay(pauseCard()); paintHud(); publish(true);
  }
  function resume() {
    if (!game || game.ended) return;
    paused = false; helpOpen = false; lastTs = 0; setOverlay(null); paintHud();
  }
  function openHelp() { helpOpen = true; setOverlay(helpCard()); paintHud(); }
  function closeHelp() { helpOpen = false; if (!running) setOverlay(idleCard()); else if (paused) setOverlay(pauseCard()); else if (game?.ended) setOverlay(endCard(game)); else setOverlay(null); paintHud(); }

  function afterCall(kind: 'keep' | 'drop' | 'repeat') {
    if (!game) return;
    const last = game.flashes[game.flashes.length - 1];
    if (kind === 'repeat') { sound.repeat(); }
    else if (last?.ok) { if (kind === 'keep') sound.keep(); else sound.drop(); buzz(8); washWith('rgba(80,255,160,ALP)', 0.22); }
    else { sound.fail(); buzz(22); shake = 1.4; washWith('rgba(255,70,50,ALP)', 0.3); }
    if (game.ended) finish();
    paintHud();
    publish(true);
  }

  function showIdle() {
    running = false; paused = false; helpOpen = false; game = null;
    setOverlay(idleCard());
    paintHud(); draw();
  }

  $('[data-pause]').addEventListener('click', () => {
    if (helpOpen) closeHelp();
    else if (!running || (game && game.ended)) start();
    else if (paused) resume();
    else pause();
  });
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-mute]').addEventListener('click', () => { sound.setMuted(!sound.muted); paintMute(); if (!sound.muted) sound.tick(); });
  $('[data-keep]').addEventListener('click', () => { if (game && !game.ended && !paused) { G.keep(game); afterCall('keep'); } });
  $('[data-drop]').addEventListener('click', () => { if (game && !game.ended && !paused) { G.drop(game); afterCall('drop'); } });
  $('[data-retransmit]').addEventListener('click', () => { if (game && !game.ended && !paused) { G.retransmit(game); afterCall('repeat'); } });
  levelButtons.forEach((b, i) => b.addEventListener('click', () => {
    if (!unlocked(i) || (i === levelIndex && running && !game?.ended)) return;
    levelIndex = i; paintLevels(); showIdle(); publish(true);
  }));
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start' || act === 'restart') start();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') { if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); start(); }
  });
  window.addEventListener('keydown', ev => {
    if (!useGameShortcut(ev, root) || ev.repeat) return;
    const k = ev.key;
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); sound.setMuted(!sound.muted); paintMute(); }
    else if (!game || game.ended || paused || helpOpen) return;
    else if (k === 'k' || k === 'K') { ev.preventDefault(); $<HTMLButtonElement>('[data-keep]').click(); }
    else if (k === 'd' || k === 'D') { ev.preventDefault(); $<HTMLButtonElement>('[data-drop]').click(); }
    else if (k === 'r' || k === 'R') { ev.preventDefault(); $<HTMLButtonElement>('[data-retransmit]').click(); }
  });

  // ---- The class room over MoQ ----
  type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
  type StationState = import('./net').StationState;
  let mode: 'missions' | 'live' = 'missions';
  let classroom: { status: ClassStatus; callsign: string; clockOffset: number; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;
  const classStatus = root.querySelector<HTMLElement>('[data-class-status]');
  const classPanel = root.closest('.game-page')?.querySelector<HTMLElement>('[data-class-panel]');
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
      pass: livePass,
      active: !!(g && running && !paused && G.currentFrame(g)),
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
    const board = classPanel?.querySelector('[data-class-board]');
    const total = classPanel?.querySelector('[data-class-total]');
    const feedEl = classPanel?.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => local.active && s.active && local.pass !== null && s.pass === local.pass && s.level === local.level && s.seq === local.seq);
    const first = crew.filter(s => !s.crc);
    const second = crew.filter(s => s.crc);
    const paired = first.length > 0 && second.length > 0 && (first.length + second.length > 2 || first[0] !== second[0]);
    const result = classPanel?.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'One station has a failed CRC and another has a clean copy of the same sequence.' : `Same pass: ${crew.length} station(s) on this frame.`)
      : 'Join the live class to compare frames.';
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
    const { ClassRoom } = await import('./net').catch(() => ({ ClassRoom: null }));
    if (!ClassRoom) {
      if (classStatus) classStatus.textContent = 'The class room could not load. You can still play on this computer.';
      return;
    }
    classroom ??= new ClassRoom({
      status(s: ClassStatus, detail?: string) {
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
    if (live) live.hidden = mode !== 'live';
    if (classPanel) classPanel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintLevels(); paintMute(); showIdle();
  raf = requestAnimationFrame(loop);
  window.addEventListener('resize', () => draw());
}
