import { useGameShortcut } from '../keyboard';
import { flashGuard } from '../flash-guard.mjs';
// Pick the Orbit: place a circular LEO on a globe, then launch. Rules in logic.mjs.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { createGameAudio } from '../../lib/game-audio';

type Game = ReturnType<typeof G.createGame>;
const root = document.querySelector<HTMLElement>('[data-pto]');
if (root) init(root);

function init(root: HTMLElement) {
  // The class board sits below the play area, outside the game's own section.
  const page = root.closest('.game-page') ?? root;
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const overlay = $('[data-overlay]');
  const statusLine = $('[data-status]');
  const canvas = $<HTMLCanvasElement>('canvas[data-stage]');
  const ctx = canvas.getContext('2d')!;
  const sound = createGameAudio();
  const { tone } = sound;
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
  let animT = 0, flashHit = 0, lastPreviewCue = -Infinity;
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
      <div class="row">${next ? '<button type="button" class="go" data-act="next">Next mission</button>' : ''}
        <button type="button" ${next ? '' : 'class="go" '}data-act="restart">Replan this mission</button></div>`;
  };

  function paintMute() {
    const btn = $<HTMLButtonElement>('[data-mute]');
    btn.setAttribute('aria-pressed', String(!sound.muted));
    btn.title = sound.muted ? 'Sound off' : 'Sound on';
    btn.innerHTML = icon(sound.muted ? 'sound-off' : 'sound-on');
  }
  function toggleSound() {
    if (!sound.muted) navigator.vibrate?.(0);
    sound.setMuted(!sound.muted);
    paintMute();
    if (!sound.muted) tone(600, 0.08, 'sine', 0.035);
  }

  let orbitReadout: { key: string; evaluation: ReturnType<typeof G.evaluate> } | null = null;
  function evaluateOrbit(g: Game) {
    if (g.launched && g.sim) return g.sim;
    const key = `${g.level.id}/${g.altKm}/${g.incDeg}/${g.raanDeg}`;
    if (orbitReadout?.key !== key) {
      orbitReadout = { key, evaluation: G.evaluate(g.level, g.altKm, g.incDeg, g.raanDeg) };
    }
    return orbitReadout.evaluation;
  }

  const displayGame = () => game ?? G.createGame(G.LEVELS[levelIndex], 1);
  function text(sel: string, value: string) {
    const el = root.querySelector(sel);
    if (el && el.textContent !== value) el.textContent = value;
  }

  function paintHud() {
    const g = game;
    if (g && !touched && (g.altKm !== startOrbit.alt || g.incDeg !== startOrbit.inc || g.raanDeg !== startOrbit.raan)) touched = true;
    const ev = evaluateOrbit(displayGame());
    text('[data-alt-read]', `${Math.round(g?.altKm ?? 500)} km`);
    text('[data-inc-read]', `${(g?.incDeg ?? 55).toFixed(1)}°`);
    text('[data-period]', `${ev.periodMin.toFixed(1)} min`);
    text('[data-passes]', ev.passes.toFixed(1));
    text('[data-eclipse]', `${(ev.eclipse * 100).toFixed(1)}%`);
    text('[data-lat]', `${ev.maxLat.toFixed(1)}°`);
    const hitCount = ev.hits.filter(h => h.ok).length;
    const fit = root.querySelector<HTMLElement>('[data-fit]');
    text('[data-fit]', `${hitCount}/${ev.hits.length} covered`);
    fit?.classList.toggle('ok', ev.hits.length > 0 && hitCount === ev.hits.length);
    const bar = root.querySelector<HTMLElement>('[data-fit-bar]');
    if (bar) bar.style.width = `${ev.hits.length ? hitCount / ev.hits.length * 100 : 0}%`;
    const left = g && running && !g.launched ? G.windowLeft(g) : null;
    text('[data-window]', left == null ? (g?.level.windowMs ? (g.launched ? 'Closed' : 'Open') : 'No limit') : `${Math.ceil(left / 1000)} s left`);
    text('[data-now]', !running ? 'Drag the orbit on the globe, then launch.'
      : g?.ended ? 'The result shows what the orbit achieved.'
      : !touched ? `${g!.level.summary} Drag the gold handle or use + and −.`
      : ev.ok ? 'All mission checks pass. Launch when you are ready.'
      : ev.reasons[0] ?? 'Adjust the orbit until the track reaches each target.');
    const list = root.querySelector<HTMLElement>('[data-targets]');
    const targetsKey = JSON.stringify(ev.hits.map(h => [h.name, h.passes, h.need, h.ok]));
    if (list && list.dataset.targetsKey !== targetsKey) {
      list.dataset.targetsKey = targetsKey;
      list.replaceChildren(...ev.hits.map(h => {
        const li = document.createElement('li');
        li.dataset.covered = String(h.ok);
        li.textContent = `${h.name} · ${h.passes}/${h.need} passes`;
        return li;
      }));
    }
    const launchBtn = root.querySelector<HTMLButtonElement>('[data-launch]');
    if (launchBtn) {
      launchBtn.disabled = helpOpen || !running || !g || !!g.launched;
      text('[data-launch]', g?.launched ? 'Launched' : 'Launch');
      launchBtn.hidden = !!g?.ended;
    }
    root.querySelectorAll<HTMLButtonElement>('[data-inc-up],[data-inc-dn],[data-alt-up],[data-alt-dn]').forEach(button => {
      button.disabled = helpOpen || !running || !g || g.launched;
    });
    text('[data-pause]', !running || g?.ended ? 'Start' : 'Replan');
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
    const g = displayGame();
    const ev = evaluateOrbit(g);
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#081524'); bg.addColorStop(1, '#1b3353');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 50; i++) ctx.fillRect(((i * 89) % 200) / 200 * w, ((i * 47) % 160) / 200 * h, 1.2, 1.2);

    // Earth
    const earth = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    earth.addColorStop(0, '#5295c9'); earth.addColorStop(0.55, '#2c6090'); earth.addColorStop(1, '#0b2542');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = earth; ctx.fill();
    // Reference grid for locating targets and comparing track tilt.
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(195,223,248,.28)';
    ctx.lineWidth = Math.max(1, k * 0.75);
    for (const lon of [0, 30, 60, 90]) {
      const x = r * Math.sin(lon * Math.PI / 180);
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(x, .5), r, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const lat of [-60, -30, 0, 30, 60]) {
      const p = project(lat, 0, cx, cy, r);
      const extent = r * Math.cos(lat * Math.PI / 180);
      ctx.beginPath(); ctx.moveTo(cx - extent, p.y); ctx.lineTo(cx + extent, p.y); ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,225,255,.65)'; ctx.lineWidth = 2 * k; ctx.stroke();

    // ground track
    ctx.beginPath();
    let started = false;
    for (const p of ev.track) {
      const q = project(p.lat, p.lon, cx, cy, r);
      if (!q.front) { started = false; continue; }
      if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
    }
    ctx.strokeStyle = ev.hits.every(h => h.ok) ? '#99e6b4' : '#b9dbff';
    ctx.lineWidth = 1.5 * k; ctx.setLineDash([3 * k, 4 * k]); ctx.stroke(); ctx.setLineDash([]);

    // targets
    for (const t of g.level.targets) {
      const q = project(t.lat, t.lon, cx, cy, r);
      if (!q.front) continue;
      const hit = ev.hits.find(h => h.id === t.id);
      const radius = Math.max(4 * k, 6 * r / 140);
      ctx.beginPath();
      if (hit?.ok) ctx.arc(q.x, q.y, radius, 0, Math.PI * 2);
      else {
        ctx.moveTo(q.x, q.y - radius);
        ctx.lineTo(q.x + radius, q.y);
        ctx.lineTo(q.x, q.y + radius);
        ctx.lineTo(q.x - radius, q.y);
        ctx.closePath();
      }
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
    const localX = Math.cos(satAng) * rx;
    const localY = Math.sin(satAng) * Math.max(8, ry);
    const sx = cx + localX * Math.cos(rot) - localY * Math.sin(rot);
    const sy = cy + localX * Math.sin(rot) + localY * Math.cos(rot);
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
      const beforeWindow = G.windowLeft(game);
      G.tick(game, dt);
      if (game.launched && !before) afterLaunch();
      const remaining = G.windowLeft(game);
      if (beforeWindow !== null && beforeWindow > 3000 && remaining !== null && remaining <= 3000) {
        tone(460, 0.07, 'triangle');
        tone(460, 0.07, 'triangle', 0.045, 0.12);
      }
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
    sound.stop();
    tone(180, 0.19, 'triangle', 0.05, 0, 480);
    if (game.won) {
      tone(523, 0.12, 'sine', 0.05, 0.19);
      tone(659, 0.13, 'sine', 0.05, 0.3);
      tone(784, 0.19, 'sine', 0.05, 0.43);
      if (mayFlash(performance.now(), reduced.matches)) flashHit = 0.28;
    } else tone(280, 0.27, 'triangle', 0.05, 0.18, 140);
    if (!sound.muted && !document.hidden) navigator.vibrate?.(game.won ? 12 : 30);
    saveBest(game);
    resultEl.innerHTML = endCard(game); resultEl.hidden = false; root.dataset.ended = 'true';
    announce(game.message);
    publish(true);
    if (mode === 'live' && classroom) classroom.sendEvent({ kind: game.won ? 'holds' : 'missed', text: game.message });
  }

  function start() {
    sound.stop();
    const level = G.LEVELS[levelIndex];
    game = G.createGame(level, (Math.random() * 0xffff) | 0);
    running = true; helpOpen = false; lastTs = 0; animT = 0; touched = false; lastPreviewCue = -Infinity;
    startOrbit = { alt: game.altKm, inc: game.incDeg, raan: game.raanDeg };
    setOverlay(null);
    resultEl.hidden = true; resultEl.innerHTML = ''; root.dataset.ended = 'false';
    announce(level.summary);
    paintHud();
    publish(true);
  }

  function doLaunch() {
    if (!game || game.launched || !running || helpOpen) return;
    sound.unlock();
    G.launch(game);
    afterLaunch();
  }

  function openHelp() { sound.stop(); drag = null; helpOpen = true; setOverlay(helpCard()); paintHud(); }
  function closeHelp() { helpOpen = false; setOverlay(null); if (!running) start(); else paintHud(); }

  function adjustOrbit(change: (g: Game) => void) {
    if (!game || game.launched || !running || helpOpen) return;
    const before = sound.muted ? null : evaluateOrbit(game);
    change(game);
    paintHud();
    if (!before) return;
    const after = evaluateOrbit(game);
    if (before === after) return;
    const now = performance.now();
    if (now - lastPreviewCue < 200) return;
    if (!before.ok && after.ok) tone(620, 0.14, 'sine', 0.045, 0, 920);
    else if (before.ok && !after.ok) tone(410, 0.13, 'triangle', 0.035, 0, 300);
    else if (after.hits.some((hit, i) => hit.ok && !before.hits[i]?.ok)) tone(720, 0.085, 'sine', 0.04);
    else return;
    lastPreviewCue = now;
  }

  canvas.addEventListener('pointerdown', ev => {
    if (!game || game.launched || !running || helpOpen) return;
    if (drag || ev.button !== 0 || !ev.isPrimary) return;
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
    if (!drag || ev.pointerId !== drag.pointerId || !game) return;
    const { cy, r } = layout();
    if (drag.kind === 'inc') {
      const next = Math.max(G.INC_MIN, Math.min(G.INC_MAX, 90 - ((p.y - cy) / r) * 70));
      adjustOrbit(g => G.setInc(g, next));
    } else if (drag.kind === 'alt') {
      const d = Math.hypot(p.x - layout().cx, p.y - cy);
      const next = G.ALT_MIN + (d / (r * 1.5) - 0.8) * (G.ALT_MAX - G.ALT_MIN);
      adjustOrbit(g => G.setAlt(g, next));
    } else if (drag.kind === 'raan') {
      const { cx } = layout();
      adjustOrbit(g => G.setRaan(g, Math.atan2(p.x - cx, cy - p.y) * 180 / Math.PI));
    }
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(event, ev => { if (ev.pointerId === drag?.pointerId) drag = null; });
  }

  $('[data-pause]').addEventListener('click', () => start());
  $('[data-restart]').addEventListener('click', () => start());
  $('[data-help]').addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  $('[data-mute]').addEventListener('click', toggleSound);
  $('[data-launch]').addEventListener('click', () => doLaunch());
  $('[data-inc-up]').addEventListener('click', () => adjustOrbit(g => G.setInc(g, g.incDeg + 2)));
  $('[data-inc-dn]').addEventListener('click', () => adjustOrbit(g => G.setInc(g, g.incDeg - 2)));
  $('[data-alt-up]').addEventListener('click', () => adjustOrbit(g => G.setAlt(g, g.altKm + 25)));
  $('[data-alt-dn]').addEventListener('click', () => adjustOrbit(g => G.setAlt(g, g.altKm - 25)));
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
    if (k === 'Enter') {
      ev.preventDefault(); if (helpOpen) closeHelp(); else if (!running || game?.ended) start(); else doLaunch(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); if (!ev.repeat) toggleSound(); }
    else if (k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); }
    else if (!game || game.launched || helpOpen || !running) return;
    else if (k === 'ArrowUp') { ev.preventDefault(); adjustOrbit(g => G.setAlt(g, g.altKm + (ev.shiftKey ? 50 : 15))); }
    else if (k === 'ArrowDown') { ev.preventDefault(); adjustOrbit(g => G.setAlt(g, g.altKm - (ev.shiftKey ? 50 : 15))); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); adjustOrbit(g => G.setInc(g, g.incDeg - (ev.shiftKey ? 5 : 1))); }
    else if (k === 'ArrowRight') { ev.preventDefault(); adjustOrbit(g => G.setInc(g, g.incDeg + (ev.shiftKey ? 5 : 1))); }
    else if (k === '[') { ev.preventDefault(); adjustOrbit(g => G.setRaan(g, g.raanDeg - 8)); }
    else if (k === ']') { ev.preventDefault(); adjustOrbit(g => G.setRaan(g, g.raanDeg + 8)); }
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
    const ev = evaluateOrbit(displayGame());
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
    const board = page.querySelector('[data-class-board]');
    const total = page.querySelector('[data-class-total]');
    const feedEl = page.querySelector('[data-class-feed]');
    if (total) total.textContent = classroom?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} in the class room.` : 'You are in the class room. Other stations will appear here.')
      : 'Press “Play with others” to join the class room.';
    const local = snapshot();
    const crew = [local, ...peers.values()].filter(s => s.level === local.level);
    const first = crew.filter(s => s.incDeg < 45);
    const second = crew.filter(s => s.incDeg > 80);
    const paired = first.length > 0 && second.length > 0;
    const result = page.querySelector('[data-crew-result]');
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
    sound.stop();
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
    const panel = page.querySelector<HTMLElement>('[data-class-panel]');
    if (live) live.hidden = mode !== 'live';
    if (panel) panel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));

  paintLevels(); paintMute(); start(); draw();
  raf = requestAnimationFrame(loop);
  window.addEventListener('resize', () => draw());
}
