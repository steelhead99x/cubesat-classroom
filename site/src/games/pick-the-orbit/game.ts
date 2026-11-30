import { useGameShortcut } from '../keyboard';
import { flashGuard } from '../flash-guard.mjs';
// Pick the Orbit: place a circular LEO on a globe, then launch. Rules in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-pto]');
if (root) init(root);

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
  const tone = (freq: number, dur: number, type: OscillatorType, gain = 0.04, slide = 0) => {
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
    tick() { tone(520, 0.04, 'sine', 0.02); },
    launch() { tone(200, 0.18, 'sawtooth', 0.05, 400); setTimeout(() => tone(880, 0.12, 'square', 0.035), 160); },
    win() { tone(392, 0.12, 'square', 0.04); setTimeout(() => tone(523, 0.12, 'square', 0.04), 100); setTimeout(() => tone(659, 0.2, 'square', 0.045), 200); },
    fail() { tone(180, 0.32, 'triangle', 0.05, -80); },
    hit() { tone(990, 0.1, 'square', 0.035); },
  };
}
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptic */ } };

function init(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const canvas = $<HTMLCanvasElement>('canvas[data-stage]');
  const ctx = canvas.getContext('2d')!;
  const sound = makeSound('pick-the-orbit:muted');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = 'pick-the-orbit:best';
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

  let levelIndex = 0, game: Game | null = null, running = false, helpOpen = false;
  let raf = 0, lastTs = 0, drag: { kind: 'alt' | 'inc' | 'raan'; pointerId: number } | null = null, hover: 'alt' | 'inc' | 'raan' | null = null;
  let animT = 0, flashHit = 0;
  const mayFlash = flashGuard();
  /** Until the player first moves the orbit, the guidance line shows the mission brief. */
  let touched = false;
  let startOrbit = { alt: 0, inc: 0, raan: 0 };
  const levelSelect = root.querySelector<HTMLSelectElement>('[data-level-select]');
  const resultEl = $('[data-result]');
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];
  const announce = (t: string) => { statusLine.textContent = t; };
  const unlocked = (i: number) => i === 0 || (best[G.LEVELS[i - 1].id] ?? 0) >= 1;

  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[G.LEVELS[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock; b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? 'locked' : (s ? '★'.repeat(s) + '☆'.repeat(3 - s) : '');
      b.setAttribute('aria-label', `Mission ${i + 1}, ${G.LEVELS[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
      const opt = levelSelect?.options[i];
      if (opt) {
        opt.disabled = lock;
        opt.textContent = `${i + 1}. ${G.LEVELS[i].name}${lock ? ' (locked: earn a star on the one before)' : s ? ' ' + '★'.repeat(s) : ''}`;
      }
    });
    if (levelSelect) levelSelect.value = String(levelIndex);
  }
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const helpCard = () => `<div class="card"><h3>How to play</h3><ul class="steps">${STEPS.map((s, i) => `<li><span class="pic">${icon(s.pic, 22)}</span><strong>${i + 1}. ${s.title}</strong><span>${s.text}</span></li>`).join('')}</ul><div class="row"><button type="button" class="go" data-act="close-help">Back to the globe</button></div></div>`;
  const endCard = (g: Game) => {
    const s = G.starsFor(g), next = levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1);
    return `<div class="head"><h3>${g.won ? 'Orbit holds' : 'Mission missed'}</h3>
      ${g.won ? `<p class="stars" aria-label="${s} of 3 stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p><p class="score">${g.score} points</p>` : ''}</div><p>${g.message}</p>
      <div class="row"><button type="button" class="go" data-act="${next ? 'next' : 'restart'}">${next ? 'Next mission' : 'Replan'}</button><button type="button" data-act="restart">Same mission</button></div>`;
  };

  function paintMute() {
    const btn = root.querySelector<HTMLButtonElement>('[data-mute]');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(!sound.muted));
    btn.setAttribute('aria-label', sound.muted ? 'Sound is off' : 'Sound is on');
    btn.title = sound.muted ? 'Sound off' : 'Sound on';
    btn.innerHTML = icon(sound.muted ? 'sound-off' : 'sound-on', 18);
  }

  function preview() {
    const g = game ?? G.createGame(G.LEVELS[levelIndex], 1);
    return G.evaluate(g.level, g.altKm, g.incDeg, g.raanDeg);
  }

  function paintHud() {
    const g = game;
    if (g && !touched && (g.altKm !== startOrbit.alt || g.incDeg !== startOrbit.inc || g.raanDeg !== startOrbit.raan)) touched = true;
    const ev = preview();
    const set = (sel: string, v: string) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
    set('[data-alt-read]', `${Math.round(g?.altKm ?? 500)} km`);
    set('[data-inc-read]', `${(g?.incDeg ?? 55).toFixed(1)}°`);
    set('[data-period]', `${ev.periodMin.toFixed(1)} min`);
    set('[data-passes]', ev.passes.toFixed(1));
    set('[data-eclipse]', `${(ev.eclipse * 100).toFixed(1)}%`);
    set('[data-lat]', `${ev.maxLat.toFixed(1)}°`);
    const fit = root.querySelector('[data-fit]');
    if (fit) {
      const hitCount = ev.hits.filter(h => h.ok).length;
      fit.textContent = ev.ok ? 'All on target' : `${hitCount} of ${ev.hits.length} hit`;
      fit.className = ev.ok ? 'ok' : '';
    }
    const bar = root.querySelector<HTMLElement>('[data-fit-bar]');
    if (bar) bar.style.width = ev.ok ? '100%' : `${Math.max(8, 40 + ev.hits.filter(h => h.ok).length * 20)}%`;
    const clock = root.querySelector('[data-window]');
    if (clock) {
      const left = g && running && !g.launched ? G.windowLeft(g) : null;
      clock.textContent = left == null ? (g?.level.windowMs ? (g.launched ? 'Closed' : 'Open') : 'No limit') : `${Math.ceil(left / 1000)} s left`;
    }
    const now = root.querySelector('[data-now]');
    if (now) {
      if (!running) now.textContent = 'Drag the orbit on the globe, then launch.';
      else if (g?.ended) now.textContent = 'Mission flown. Pick Same mission to plan it again, or try the next one.';
      else if (!touched) now.textContent = `${g!.level.summary} Drag the gold handle or use + and −.`;
      else if (ev.ok) now.textContent = 'The track crosses every target. Launch when you are ready.';
      else now.textContent = ev.reasons[0] ?? 'Adjust the orbit until the track hits each target.';
    }
    const list = root.querySelector('[data-targets]');
    if (list) {
      list.replaceChildren(...ev.hits.map(h => {
        const li = document.createElement('li');
        li.className = h.ok ? 'ok' : '';
        li.textContent = `${h.name}: ${h.passes} pass${h.passes === 1 ? '' : 'es'} (need ${h.need})`;
        return li;
      }));
    }
    const planning = running && !!g && !g.launched && !helpOpen;
    for (const selector of ['[data-alt-up]', '[data-alt-dn]', '[data-inc-up]', '[data-inc-dn]']) {
      $(selector).toggleAttribute('disabled', !planning);
    }
    const launchBtn = root.querySelector<HTMLButtonElement>('[data-launch]');
    if (launchBtn) {
      launchBtn.disabled = !planning;
      launchBtn.textContent = g?.launched ? 'Launched' : 'Launch';
      launchBtn.hidden = !!g?.ended;
    }
    const startBtn = root.querySelector<HTMLButtonElement>('[data-pause]');
    if (startBtn) startBtn.textContent = !running || (g && g.ended) ? 'Start' : 'Replan';
    paintMute();
  }

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  /** Device pixels per CSS pixel on the canvas, so text and handles keep a readable, tappable size. */
  const pxScale = () => canvas.width / Math.max(1, canvas.clientWidth);
  function layout() {
    const w = canvas.width, h = canvas.height;
    const cx = w * 0.48, cy = h * 0.52, r = Math.min(w, h) * 0.32;
    return { w, h, cx, cy, r };
  }

  function project(lat: number, lon: number, cx: number, cy: number, r: number) {
    const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    const x = cx + r * Math.cos(la) * Math.sin(lo);
    const y = cy - r * Math.sin(la);
    const z = Math.cos(la) * Math.cos(lo);
    return { x, y, z, front: z >= 0 };
  }

  function draw() {
    sizeCanvas();
    const { w, h, cx, cy, r } = layout();
    const k = pxScale(), cssW = w / k;
    const g = game ?? G.createGame(G.LEVELS[levelIndex], 1);
    const ev = game?.sim && game.launched ? game.sim : G.evaluate(g.level, g.altKm, g.incDeg, g.raanDeg);
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#02010c'); bg.addColorStop(1, '#0a1638');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 50; i++) ctx.fillRect(((i * 89) % 200) / 200 * w, ((i * 47) % 160) / 200 * h, 1.2, 1.2);

    // Earth
    const earth = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    earth.addColorStop(0, '#4aa3ff'); earth.addColorStop(0.55, '#1a5fbf'); earth.addColorStop(1, '#06214a');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = earth; ctx.fill();
    // simple land blobs (not a map, just a globe cue)
    const lands = [
      [15, -90, 28, 40], [40, 10, 22, 18], [0, 20, 30, 22], [10, 80, 22, 18],
      [-20, 130, 26, 20], [-40, -70, 18, 14], [70, 40, 16, 20],
    ];
    for (const [lat, lon, a, b] of lands) {
      const p = project(lat, lon, cx, cy, r);
      if (!p.front) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, a * r / 140, b * r / 140, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(40,140,80,.55)'; ctx.fill();
    }
    // night cap
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = 'rgba(0,0,20,.28)'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,220,255,.35)'; ctx.lineWidth = 2; ctx.stroke();

    // ground track
    ctx.beginPath();
    let started = false;
    for (const p of ev.track) {
      const q = project(p.lat, p.lon, cx, cy, r);
      if (!q.front) { started = false; continue; }
      if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
    }
    ctx.strokeStyle = ev.ok ? 'rgba(140,255,190,.9)' : 'rgba(255,210,63,.85)';
    ctx.lineWidth = 2; ctx.stroke();

    // targets
    for (const t of g.level.targets) {
      const q = project(t.lat, t.lon, cx, cy, r);
      if (!q.front) continue;
      const hit = ev.hits.find(h => h.id === t.id);
      ctx.beginPath(); ctx.arc(q.x, q.y, 6 * r / 140, 0, Math.PI * 2);
      ctx.fillStyle = hit?.ok ? '#8dffb0' : '#ff6b5a';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${Math.round(Math.max(13, 13 * cssW / 640) * k)}px ui-sans-serif, sans-serif`;
      ctx.textAlign = 'left';
      ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(2,1,12,.85)'; ctx.lineJoin = 'round';
      ctx.strokeText(t.name, q.x + 8 * k, q.y - 6 * k);
      ctx.fillText(t.name, q.x + 8 * k, q.y - 6 * k);
    }

    // orbit ellipse in the image plane, tilted by inclination, sized by altitude
    const scale = 1 + (g.altKm - 300) / 1800;
    const rx = r * scale * 1.18, ry = r * scale * (0.22 + 0.78 * Math.cos(g.incDeg * Math.PI / 180));
    const rot = (90 - g.incDeg) * Math.PI / 180 * 0.15;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.beginPath(); ctx.ellipse(0, 0, rx, Math.max(8, ry), 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = (hover === 'alt' ? 5 : 3) * k; ctx.stroke();
    // inclination handle (top of ellipse): at least 22 CSS px across so a finger can find it
    const hx = 0, hy = -ry;
    ctx.beginPath(); ctx.arc(hx, hy, (hover === 'inc' ? 13 : 11) * k, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.strokeStyle = '#0b1240'; ctx.lineWidth = 2 * k; ctx.stroke();
    ctx.restore();

    // satellite (planning: fixed; after launch: moving)
    const u = game?.launched ? animT * 0.0008 : 0.15;
    const satAng = u * Math.PI * 2;
    const sx = cx + Math.cos(satAng + rot) * rx;
    const sy = cy + Math.sin(satAng + rot) * ry;
    ctx.fillStyle = '#e8f0ff';
    ctx.fillRect(sx - 7 * k, sy - 4 * k, 14 * k, 8 * k);
    ctx.fillStyle = '#7ec8ff';
    ctx.fillRect(sx - 16 * k, sy - 3 * k, 8 * k, 6 * k);
    ctx.fillRect(sx + 8 * k, sy - 3 * k, 8 * k, 6 * k);

    if (flashHit > 0 && reduced.matches) flashHit = 0;
    if (flashHit > 0) {
      ctx.fillStyle = `rgba(140,255,190,${flashHit})`;
      ctx.fillRect(0, 0, w, h);
      flashHit *= 0.85;
    }

    // Orbit readout on a dark pill, never smaller than 14 CSS px. On a narrow globe the same
    // numbers sit in the panel under it, so the pill steps aside instead of covering targets.
    if (cssW < 520) return;
    const fs = Math.round(Math.max(14, 14 * cssW / 640) * k);
    ctx.font = `700 ${fs}px ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const readout = `${Math.round(g.altKm)} km · ${g.incDeg.toFixed(1)}° · ${ev.periodMin.toFixed(1)} min`;
    const tw = ctx.measureText(readout).width, padX = 8 * k, padY = 5 * k, x0 = 8 * k, y0 = 8 * k;
    ctx.fillStyle = 'rgba(2,1,12,.72)';
    ctx.fillRect(x0, y0, tw + padX * 2, fs + padY * 2);
    ctx.fillStyle = '#eef3ff';
    ctx.textBaseline = 'top';
    ctx.fillText(readout, x0 + padX, y0 + padY + fs * 0.08);
    ctx.textBaseline = 'alphabetic';
  }

  function canvasPoint(ev: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    return { x: (ev.clientX - rect.left) * dpr, y: (ev.clientY - rect.top) * dpr, dpr };
  }

  function hitHandle(p: { x: number; y: number }): 'alt' | 'inc' | 'raan' | null {
    if (!game || game.launched) return null;
    const { cx, cy, r } = layout();
    const g = game;
    const scale = 1 + (g.altKm - 300) / 1800;
    const rx = r * scale * 1.18, ry = r * scale * (0.22 + 0.78 * Math.cos(g.incDeg * Math.PI / 180));
    const rot = (90 - g.incDeg) * Math.PI / 180 * 0.15;
    const hx = cx + Math.sin(rot) * ry, hy = cy - Math.cos(rot) * ry;
    if (Math.hypot(p.x - hx, p.y - hy) < 24 * pxScale()) return 'inc';
    const dx = p.x - cx, dy = p.y - cy;
    const xr = dx * Math.cos(-rot) - dy * Math.sin(-rot);
    const yr = dx * Math.sin(-rot) + dy * Math.cos(-rot);
    const dist = Math.hypot(xr / rx, yr / Math.max(8, ry));
    if (Math.abs(dist - 1) < 0.14) return 'alt';
    if (Math.hypot(dx, dy) < r) return 'raan';
    return null;
  }

  function loop(ts: number) {
    raf = requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (running && game && !game.ended && !helpOpen) {
      const before = game.launched;
      G.tick(game, dt);
      if (game.launched && !before) afterLaunch();
      if (game.launched) animT += reduced.matches ? 0 : dt;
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

  function afterLaunch() {
    if (!game) return;
    sound.launch();
    buzz(12);
    if (game.won) {
      sound.win();
      if (mayFlash(performance.now(), reduced.matches)) flashHit = 0.28;
      const hits = game.sim?.hits.filter(h => h.ok).length ?? 0;
      if (hits) sound.hit();
    } else { sound.fail(); buzz(30); }
    saveBest(game);
    resultEl.innerHTML = endCard(game); resultEl.hidden = false; root.dataset.ended = 'true';
    announce(game.message);
    publish(true);
    if (mode === 'live' && classroom) classroom.sendEvent({ kind: game.won ? 'holds' : 'missed', text: game.message });
  }

  function start() {
    drag = null;
    const level = G.LEVELS[levelIndex];
    game = G.createGame(level, (Math.random() * 0xffff) | 0);
    running = true; helpOpen = false; lastTs = 0; animT = 0; touched = false;
    startOrbit = { alt: game.altKm, inc: game.incDeg, raan: game.raanDeg };
    setOverlay(null);
    resultEl.hidden = true; resultEl.innerHTML = ''; root.dataset.ended = 'false';
    announce(level.summary);
    paintHud();
    publish(true);
  }

  function doLaunch() {
    if (!game || game.launched || !running || helpOpen) return;
    G.launch(game);
    afterLaunch();
  }

  function openHelp() { drag = null; helpOpen = true; setOverlay(helpCard()); paintHud(); }
  function closeHelp() { helpOpen = false; setOverlay(null); if (!running) start(); else paintHud(); }

  canvas.addEventListener('pointerdown', ev => {
    if (drag || ev.button !== 0 || !game || game.launched || !running || helpOpen) return;
    const kind = hitHandle(canvasPoint(ev));
    if (!kind) return;
    drag = { kind, pointerId: ev.pointerId };
    canvas.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  canvas.addEventListener('pointermove', ev => {
    const p = canvasPoint(ev);
    hover = hitHandle(p);
    canvas.style.cursor = hover ? (hover === 'raan' ? 'grab' : 'ns-resize') : 'default';
    if (!drag || drag.pointerId !== ev.pointerId || !game) return;
    const { cy, r } = layout();
    if (drag.kind === 'inc') {
      const next = Math.max(G.INC_MIN, Math.min(G.INC_MAX, 90 - ((p.y - cy) / r) * 70));
      if (Math.abs(next - game.incDeg) >= 0.4) sound.tick();
      G.setInc(game, next);
    } else if (drag.kind === 'alt') {
      const d = Math.hypot(p.x - layout().cx, p.y - cy);
      const next = G.ALT_MIN + (d / (r * 1.5) - 0.8) * (G.ALT_MAX - G.ALT_MIN);
      G.setAlt(game, next);
    } else if (drag.kind === 'raan') {
      const { cx } = layout();
      G.setRaan(game, Math.atan2(p.x - cx, cy - p.y) * 180 / Math.PI);
    }
    paintHud();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(event, ev => { if (drag?.pointerId === ev.pointerId) drag = null; });
  }
  window.addEventListener('blur', () => { drag = null; });

  $('[data-pause]').addEventListener('click', () => start());
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-mute]').addEventListener('click', () => { sound.setMuted(!sound.muted); paintMute(); if (!sound.muted) sound.tick(); });
  $('[data-launch]').addEventListener('click', () => doLaunch());
  $('[data-inc-up]').addEventListener('click', () => { if (game && !game.launched && !helpOpen) { G.setInc(game, game.incDeg + 2); paintHud(); } });
  $('[data-inc-dn]').addEventListener('click', () => { if (game && !game.launched && !helpOpen) { G.setInc(game, game.incDeg - 2); paintHud(); } });
  $('[data-alt-up]').addEventListener('click', () => { if (game && !game.launched && !helpOpen) { G.setAlt(game, game.altKm + 25); paintHud(); } });
  $('[data-alt-dn]').addEventListener('click', () => { if (game && !game.launched && !helpOpen) { G.setAlt(game, game.altKm - 25); paintHud(); } });
  levelButtons.forEach((b, i) => b.addEventListener('click', () => {
    if (!unlocked(i)) return;
    levelIndex = i; paintLevels(); start();
  }));
  levelSelect?.addEventListener('change', () => {
    const i = Number(levelSelect.value);
    if (!Number.isInteger(i) || !unlocked(i)) { levelSelect.value = String(levelIndex); return; }
    levelIndex = i; paintLevels(); start();
  });
  resultEl.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'restart') start();
    else if (act === 'next') { if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); start(); }
  });
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'start' || act === 'restart') start();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') { if (levelIndex + 1 < G.LEVELS.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); start(); }
  });
  window.addEventListener('keydown', ev => {
    if (!useGameShortcut(ev, root)) return;
    const k = ev.key;
    if (ev.repeat && !k.startsWith('Arrow') && k !== '[' && k !== ']') return;
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!running || game?.ended) start(); else doLaunch(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); sound.setMuted(!sound.muted); paintMute(); }
    else if (k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); }
    else if (!game || game.launched || helpOpen || !running) return;
    else if (k === 'ArrowUp') { ev.preventDefault(); G.setAlt(game, game.altKm + (ev.shiftKey ? 50 : 15)); paintHud(); }
    else if (k === 'ArrowDown') { ev.preventDefault(); G.setAlt(game, game.altKm - (ev.shiftKey ? 50 : 15)); paintHud(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); G.setInc(game, game.incDeg - (ev.shiftKey ? 5 : 1)); paintHud(); }
    else if (k === 'ArrowRight') { ev.preventDefault(); G.setInc(game, game.incDeg + (ev.shiftKey ? 5 : 1)); paintHud(); }
    else if (k === '[') { ev.preventDefault(); G.setRaan(game, game.raanDeg - 8); paintHud(); }
    else if (k === ']') { ev.preventDefault(); G.setRaan(game, game.raanDeg + 8); paintHud(); }
  });

  // ---- The class room over MoQ ----
  type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
  type StationState = import('./net').StationState;
  let mode: 'missions' | 'live' = 'missions';
  let classroom: { status: ClassStatus; callsign: string; start(): Promise<void>; stop(): void; sendStation(s: object, force?: boolean): void; sendEvent(n: { kind: string; text: string }): void } | null = null;
  const classStatus = root.querySelector<HTMLElement>('[data-class-status]');
  const classPanel = root.closest('.game-page')?.querySelector<HTMLElement>('[data-class-panel]');
  const peers = new Map<string, StationState>();
  const feed: string[] = [];
  function snapshot() {
    const g = game;
    const level = g?.level ?? G.LEVELS[levelIndex];
    const ev = g ? G.evaluate(level, g.altKm, g.incDeg, g.raanDeg) : G.evaluate(level, 500, 55, 0);
    return {
      level: level.id ?? level.name,
      altKm: g?.altKm ?? 500,
      incDeg: g?.incDeg ?? 55,
      periodMin: ev.periodMin,
      passes: ev.passes,
      eclipse: ev.eclipse,
      fit: ev.ok,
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
    const first = crew.filter(s => s.incDeg < 45);
    const second = crew.filter(s => s.incDeg > 80);
    const paired = first.length > 0 && second.length > 0;
    const result = classPanel?.querySelector('[data-crew-result]');
    if (result) result.textContent = classroom?.status === 'live'
      ? (paired ? 'The class has both a low-inclination and a polar plan on this mission.' : `Same mission: ${crew.length} station(s).`)
      : 'Join the live class to compare plans.';
    if (board) {
      board.replaceChildren(...[...peers.values()].slice(0, 12).map(s => {
        const li = document.createElement('li');
        li.textContent = `${s.cs}: ${Math.round(s.altKm)} km / ${s.incDeg.toFixed(1)}° · ${s.periodMin.toFixed(1)} min${s.fit ? ' · on target' : ''}`;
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

  paintLevels(); paintMute(); start(); draw();
  raf = requestAnimationFrame(loop);
  window.addEventListener('resize', () => draw());
}
