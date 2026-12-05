import { useGameShortcut } from './keyboard';
// Shared frame for the field games (Recovery Clock, Balloon Watch, Swarm Count).
//
// Each game brings its own rules (logic.mjs, pure and tested) and drawing. This file runs the
// parts they share:
//   - the stage: a canvas that fills its container and draws a 640×400 scene, letterboxed so it
//     keeps its shape at any size;
//   - levels with stars saved on this computer, Start / Pause / Start again, the help card;
//   - sound (muted by default) and haptics;
//   - the class view over MoQ (Play with others), including the original field round: an
//     observer opens a round, the crew locks in predictions, the observer shares the reading.
//     The event shapes are unchanged: { kind: 'round', text: <uuid> } and
//     { kind: 'reading', text: '<uuid>/<value>' }. Solo results go out as { kind: 'score' }.
// Without the relay everything still works on this computer.
import { flashGuard } from './flash-guard.mjs';
import { bindFieldAudio } from './field-audio';

export const W = 640;
export const H = 400;

export interface KitResult { ended: boolean; won: boolean; message: string; score: number; stars: number }

type Feel = ReturnType<typeof createFeel>['feel'];

function createFeel(root: HTMLElement) {
  let vibrating = false;
  function stopVibration() {
    if (!vibrating) return;
    vibrating = false;
    try { navigator.vibrate?.(0); } catch { /* vibration may be blocked */ }
  }
  const { audio, toggle } = bindFieldAudio(root, stopVibration);
  function buzz(pattern: number | number[]) {
    if (audio.muted || document.hidden) return;
    try { vibrating = navigator.vibrate?.(pattern) === true; } catch { /* vibration may be blocked */ }
  }
  const { tone, noise } = audio;
  const feel = {
    tone, noise, buzz,
    tap() { tone(560, 0.05, 'sine', 0.03); buzz(10); },
    good() { tone(880, 0.08, 'sine', 0.04); tone(1175, 0.12, 'sine', 0.03, 0.07); buzz([15, 20, 15]); },
    win() { tone(523, 0.12); tone(659, 0.14, 'sine', 0.05, 0.1); tone(784, 0.24, 'sine', 0.05, 0.22); buzz([15, 25, 15, 25, 40]); },
    lose() { tone(300, 0.12, 'triangle', 0.04); tone(205, 0.2, 'triangle', 0.035, 0.12); buzz([35, 25, 35]); },
  };
  return { feel, toggle, unlock: audio.unlock, stop() { audio.stop(); stopVibration(); } };
}

export interface FieldRound { unit: string; max: number; tolerance: number; tool: 'timer' | 'counter' | 'none' }

export interface KitConfig<L extends { id: string; name: string; summary: string }, G extends KitResult> {
  id: string;
  root: HTMLElement;
  levels: L[];
  create(level: L, index: number): G;
  step(game: G, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, game: G | null, level: L, now: number, reduced: boolean, big: number): void;
  hud(game: G | null, level: L, paused: boolean): void;
  juice?(game: G, feel: Feel, kit: Kit<G>): void;
  idleHtml(level: L): string;
  helpHtml: string;
  key?(ev: KeyboardEvent, game: G | null): boolean;
  scoreText(game: G, level: L): string;
  resultMetrics?(game: G): { label: string; value: string }[];
  field: FieldRound;
}

export interface Kit<G> {
  readonly game: G | null;
  readonly running: boolean;
  readonly feel: Feel;
  readonly canvas: HTMLCanvasElement;
  announce(text: string): void;
  flash(color: string): void;
  shake(px: number): void;
  toStage(ev: PointerEvent | MouseEvent): { x: number; y: number };
  start(): void;
  refresh(): void;
}

type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';
interface Room {
  status: ClassStatus; callsign: string; player: string; clockOffset: number;
  start(): Promise<void>; stop(): void; sendEvent(n: { kind: string; text: string }): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function mountKit<L extends { id: string; name: string; summary: string }, G extends KitResult>(cfg: KitConfig<L, G>): Kit<G> {
  const { root } = cfg;
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const canvas = $<HTMLCanvasElement>('canvas[data-stage]')!;
  const ctx = canvas.getContext('2d')!;
  const overlay = $('[data-overlay]')!;
  const statusLine = $('[data-status]');
  const sound = createFeel(root);
  const { feel } = sound;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bestKey = cfg.id + ':best';
  const best: Record<string, number> = {};
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(bestKey) ?? '{}');
    if (raw && typeof raw === 'object') for (const l of cfg.levels) {
      const v = (raw as Record<string, unknown>)[l.id];
      if (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3) best[l.id] = v as number;
    }
  } catch { /* private mode */ }

  let levelIndex = 0, game: G | null = null, running = false, paused = false, helpOpen = false;
  let afterHelp: string | null = null, last = performance.now();
  let flashColor = '', flashAt = 0, shakePx = 0, shakeAt = 0;
  const mayFlash = flashGuard();
  const levelButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-level]')];

  // ---- Stage sizing: the canvas fills its box; the scene keeps a 16:10 shape inside it. ----
  let scale = 1, offX = 0, offY = 0, dpr = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    scale = Math.min(canvas.width / W, canvas.height / H);
    offX = (canvas.width - W * scale) / 2;
    offY = (canvas.height - H * scale) / 2;
    paint();
  }
  new ResizeObserver(resize).observe(canvas);

  function toStage(ev: PointerEvent | MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) * dpr - offX) / scale, y: ((ev.clientY - r.top) * dpr - offY) / scale };
  }

  function paint() {
    const now = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050816';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    let sx = 0, sy = 0;
    if (shakePx && !reduced.matches && now - shakeAt < 350) {
      const k = 1 - (now - shakeAt) / 350;
      sx = (Math.random() - 0.5) * shakePx * k; sy = (Math.random() - 0.5) * shakePx * k;
    }
    ctx.setTransform(scale, 0, 0, scale, offX + sx * scale, offY + sy * scale);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    cfg.draw(ctx, game, cfg.levels[levelIndex], now, reduced.matches, Math.min(1.9, Math.max(1, 0.8 / (scale / dpr))));
    if (flashColor && now - flashAt < 260 && !reduced.matches) {
      ctx.globalAlpha = 0.22 * (1 - (now - flashAt) / 260);
      ctx.fillStyle = flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const announce = (t: string) => { if (statusLine) statusLine.textContent = t; };
  const unlocked = (i: number) => i === 0 || (best[cfg.levels[i - 1].id] ?? 0) >= 1;
  function paintLevels() {
    levelButtons.forEach((b, i) => {
      const s = best[cfg.levels[i].id] ?? 0, lock = !unlocked(i);
      b.disabled = lock;
      b.setAttribute('aria-pressed', String(i === levelIndex));
      const stars = b.querySelector('[data-stars]');
      if (stars) stars.textContent = lock ? '🔒' : '★'.repeat(s) + '☆'.repeat(3 - s);
      b.setAttribute('aria-label', `Level ${i + 1}, ${cfg.levels[i].name}, ${lock ? 'locked' : s + ' of 3 stars'}`);
    });
  }
  function setOverlay(html: string | null) {
    if (!html) { overlay.innerHTML = ''; overlay.hidden = true; return; }
    overlay.hidden = false; overlay.innerHTML = html;
  }
  const pauseCard = () => `<div class="card slim"><h3>Paused</h3><div class="row"><button type="button" class="go" data-act="resume">Resume</button><button type="button" data-act="restart">Start again</button></div></div>`;
  const helpCard = () => `<div class="card"><h3>How to play</h3>${cfg.helpHtml}<div class="row"><button type="button" class="go" data-act="close-help">Got it</button></div></div>`;
  const endCard = (g: G) => {
    const next = g.won && levelIndex + 1 < cfg.levels.length && unlocked(levelIndex + 1);
    const metrics = cfg.resultMetrics?.(g).map(({ label, value }) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
    return `<div class="card slim"><h3>${g.won ? 'Mission done' : 'Mission lost'}</h3>${g.won ? `<p class="stars" aria-label="${g.stars} of 3 stars">${'★'.repeat(g.stars)}${'☆'.repeat(3 - g.stars)}</p>` : ''}<p class="score">Score ${g.score}</p><p>${esc(g.message)}</p>${metrics ? `<dl class="result-metrics">${metrics}</dl>` : ''}
      <div class="row"><button type="button" class="go" data-act="${next ? 'next' : 'restart'}">${next ? 'Next level' : 'Try again'}</button>${next ? '<button type="button" data-act="restart">Replay</button>' : ''}</div></div>`;
  };

  function hud() { cfg.hud(game, cfg.levels[levelIndex], paused); const p = $<HTMLButtonElement>('[data-pause]'); if (p) p.textContent = helpOpen ? 'Close help' : !running ? 'Start' : paused ? 'Resume' : 'Pause'; }
  function showIdle() {
    sound.stop();
    running = false; paused = false; helpOpen = false; game = null; root.dataset.playing = '0';
    setOverlay(cfg.idleHtml(cfg.levels[levelIndex])); hud(); paint();
  }
  function start() {
    sound.stop();
    helpOpen = false; paused = false;
    game = cfg.create(cfg.levels[levelIndex], levelIndex);
    running = true; last = performance.now(); root.dataset.playing = '1';
    setOverlay(null); sound.unlock();
    announce(`Started ${cfg.levels[levelIndex].name}.`);
    hud(); paint();
  }
  function pause() { if (!running || !game || game.ended) return; sound.stop(); paused = true; setOverlay(pauseCard()); announce('Paused.'); hud(); }
  function resume() { if (!game || game.ended) return; sound.unlock(); paused = false; last = performance.now(); setOverlay(null); announce('Resumed.'); hud(); }
  function openHelp() { sound.stop(); afterHelp = overlay.hidden ? null : overlay.innerHTML; helpOpen = true; if (running && game && !game.ended) paused = true; setOverlay(helpCard()); hud(); }
  function closeHelp() {
    helpOpen = false;
    if (afterHelp) { setOverlay(afterHelp); afterHelp = null; hud(); return; }
    if (!game) { setOverlay(cfg.idleHtml(cfg.levels[levelIndex])); hud(); return; }
    if (game.ended) { setOverlay(endCard(game)); hud(); return; }
    resume();
  }
  function finish(g: G) {
    running = false; root.dataset.playing = '0';
    if (g.won && g.stars > (best[cfg.levels[levelIndex].id] ?? 0)) {
      best[cfg.levels[levelIndex].id] = g.stars;
      try { localStorage.setItem(bestKey, JSON.stringify(best)); } catch { /* private mode */ }
    }
    paintLevels();
    if (g.won) feel.win(); else feel.lose();
    setOverlay(endCard(g)); announce(g.message);
    if (room?.status === 'live') room.sendEvent({ kind: 'score', text: cfg.scoreText(g, cfg.levels[levelIndex]).slice(0, 80) });
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !paused && game && !game.ended) {
      cfg.step(game, dt);
      cfg.juice?.(game, feel, kit);
      if (game.ended) finish(game);
      hud();
    }
    paint();
    requestAnimationFrame(tick);
  }

  const kit: Kit<G> = {
    get game() { return game; },
    get running() { return running && !paused; },
    feel, canvas,
    announce,
    // At most three washes a second and none with reduced motion (WCAG 2.3.1), see flash-guard.mjs.
    flash(color) { const now = performance.now(); if (mayFlash(now, reduced.matches)) { flashColor = color; flashAt = now; } },
    shake(px) { shakePx = px; shakeAt = performance.now(); },
    toStage,
    start,
    refresh() { hud(); paint(); },
  };

  levelButtons.forEach((b, i) => b.addEventListener('click', () => { if (!unlocked(i)) return; levelIndex = i; paintLevels(); showIdle(); }));
  $('[data-pause]')?.addEventListener('click', () => { if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); else pause(); });
  $('[data-restart]')?.addEventListener('click', () => start());
  $('[data-help]')?.addEventListener('click', () => helpOpen ? closeHelp() : openHelp());
  overlay.addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'start' || act === 'restart') start();
    else if (act === 'resume') resume();
    else if (act === 'help') openHelp();
    else if (act === 'close-help') closeHelp();
    else if (act === 'next') { if (levelIndex + 1 < cfg.levels.length && unlocked(levelIndex + 1)) levelIndex += 1; paintLevels(); start(); }
  });
  window.addEventListener('keydown', ev => {
    if (!useGameShortcut(ev, root)) return;
    if (cfg.key?.(ev, running && !paused ? game : null)) { ev.preventDefault(); return; }
    const k = ev.key;
    if (k === 'Enter') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (!game || game.ended || !running) start(); else if (paused) resume(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { ev.preventDefault(); if (helpOpen) closeHelp(); else if (paused) resume(); else pause(); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); helpOpen ? closeHelp() : openHelp(); }
    else if ((k === 'm' || k === 'M') && !ev.repeat) { ev.preventDefault(); sound.toggle(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.stop(); pause(); } });

  // ---- The class view over MoQ and the field round ----
  let mode: 'missions' | 'live' = 'missions';
  let room: Room | null = null;
  const classStatus = $('[data-class-status]');
  const retryCrew = $<HTMLButtonElement>('[data-retry-crew]');
  // The class board sits below the play area, outside the game's own section.
  const classPanel = (root.closest('.game-page') ?? root).querySelector<HTMLElement>('[data-class-panel]');
  const feedEl = classPanel?.querySelector<HTMLElement>('[data-class-feed]') ?? null;
  const peersEl = classPanel?.querySelector<HTMLElement>('[data-class-total]') ?? null;
  const feed: string[] = [];
  const peers = new Map<string, number>();
  const privateCrew = new URL(location.href).searchParams.has('crew');
  let peerPrompt: ReturnType<typeof setTimeout> | undefined;
  function waitForCrew() {
    clearTimeout(peerPrompt);
    peerPrompt = setTimeout(() => {
      if (room?.status !== 'live' || peers.size || !classStatus) return;
      if (retryCrew) retryCrew.hidden = false;
      classStatus.textContent = privateCrew
        ? 'No crew updates yet. Ask everyone to reload and open the same full invite.'
        : 'No crew updates yet. Share this game page to invite someone.';
    }, 10_000);
  }
  const paintFeed = () => {
    if (feedEl) feedEl.replaceChildren(...feed.map(t => Object.assign(document.createElement('li'), { textContent: t })));
    if (peersEl) peersEl.textContent = room?.status === 'live'
      ? (peers.size ? `${peers.size} other station${peers.size === 1 ? '' : 's'} heard in this room.` : `You are ${room.callsign}. Others will appear here.`)
      : 'Press “Play with others” to join.';
  };
  const hear = (t: string) => { feed.unshift(t); if (feed.length > 8) feed.pop(); paintFeed(); };

  // Field round: the same flow and event shapes as the original field page.
  const fr = cfg.field;
  const openBtn = $<HTMLButtonElement>('[data-open]');
  const report = $<HTMLFormElement>('[data-report]');
  const prediction = $<HTMLFormElement>('[data-predict]');
  const result = $('[data-result]');
  const observed = report?.querySelector<HTMLInputElement>('input[type=number]') ?? null;
  const measure = $('[data-measure]');
  const clock = $<HTMLButtonElement>('[data-clock]');
  let round = '', observer = '', estimate: number | null = null, completed = false, timerStart: number | null = null;
  let observerAway = false;
  const recentReadingMs = 30_000;
  let lastReading: { value: number; at: number } | null = null;
  let recentResultAt = 0;
  const roomNow = () => Date.now() + (room?.clockOffset ?? 0);
  const finished = new Set<string>();
  if (clock) clock.onclick = () => {
    if (!observed) return;
    sound.unlock();
    if (timerStart === null) {
      timerStart = performance.now();
      clock.textContent = 'Stop at touchdown';
      feel.tone(680, 0.12, 'sine', 0.035);
    } else {
      observed.value = String(Math.round((performance.now() - timerStart) / 1000));
      timerStart = null;
      clock.textContent = 'Start timer';
      feel.tone(450, 0.14, 'sine', 0.035, 0, 280);
    }
  };
  $('[data-count]')?.addEventListener('click', () => { if (observed) observed.value = String(Math.min(fr.max, (Number(observed.value) || 0) + 1)); });
  const predictBtn = () => prediction?.querySelector('button') ?? null;
  function begin(id: string, owner: string) {
    round = id; observer = owner; completed = false; estimate = null; observerAway = false; lastReading = null;
    prediction?.reset(); report?.reset();
    if (measure) measure.textContent = '';
    timerStart = null; if (clock) clock.textContent = 'Start timer';
    const pb = predictBtn(); if (pb) pb.disabled = false;
    if (report) report.hidden = owner !== 'local';
    if (openBtn) openBtn.disabled = true;
    if (result) result.textContent = owner === 'local' ? 'Round open. Give the crew time to lock in, then share what you see.' : 'Round open. Lock in your prediction.';
  }
  function close(value: number) {
    completed = true;
    finished.add(round);
    if (report) report.hidden = true;
    if (openBtn) openBtn.disabled = false;
    const pb = predictBtn(); if (pb) pb.disabled = true;
    const hit = estimate !== null && Math.abs(estimate - value) <= fr.tolerance;
    if (result) result.textContent = `Observed: ${value} ${fr.unit}. ` + (estimate === null ? 'Round closed.' : `Your prediction: ${estimate}. ${hit ? 'Within ' + fr.tolerance + ' ' + fr.unit + '. Nice call!' : 'Off by ' + Math.abs(estimate - value) + '. Try the next round.'}`);
    if (hit) feel.good();
    else if (estimate !== null) feel.tone(375, 0.16, 'triangle', 0.035, 0, 260);
    else if (observer === 'local') feel.tap();
  }
  if (openBtn) openBtn.onclick = () => { begin(crypto.randomUUID(), 'local'); sound.unlock(); feel.tap(); room?.sendEvent({ kind: 'round', text: round }); };
  function sendHeartbeat() {
    if (room?.status !== 'live') return;
    if (!round && recentResultAt && roomNow() - recentResultAt > recentReadingMs) {
      recentResultAt = 0;
      if (result) result.textContent = 'Waiting for an observer to open a round.';
    }
    const cutoff = performance.now() - 10_000;
    let changed = false;
    for (const [id, heardAt] of peers) {
      if (heardAt >= cutoff) continue;
      changed = peers.delete(id) || changed;
      markObserverAway(id);
    }
    if (changed) {
      if (!peers.size) {
        if (retryCrew) retryCrew.hidden = false;
        if (classStatus) classStatus.textContent = 'Crew updates paused. Check that everyone opened the same invite.';
      }
      paintFeed();
    }
    room.sendEvent({ kind: 'presence', text: 'ready' });
    if (observer !== 'local' || !round) return;
    if (completed && lastReading && roomNow() - lastReading.at <= recentReadingMs) {
      room.sendEvent({ kind: 'recent-reading', text: `${round}/${lastReading.value}/${lastReading.at}` });
    }
    else if (!completed) room?.sendEvent({ kind: 'round', text: round });
  }
  let heartbeat = window.setInterval(sendHeartbeat, 1500);
  let pageParked = false;
  if (prediction) prediction.onsubmit = ev => {
    ev.preventDefault();
    if (!round || completed || estimate !== null) return;
    estimate = prediction.querySelector('input')!.valueAsNumber;
    sound.unlock();
    feel.tone(590, 0.12, 'sine', 0.035, 0, 780);
    const pb = predictBtn(); if (pb) pb.disabled = true;
    if (result) result.textContent = `Locked at ${estimate} ${fr.unit}. Waiting for the observer.`;
  };
  if (report) report.onsubmit = ev => {
    ev.preventDefault();
    if (completed || observer !== 'local' || !observed) return;
    const value = observed.valueAsNumber;
    sound.unlock();
    lastReading = { value, at: Math.round(roomNow()) };
    room?.sendEvent({ kind: 'reading', text: round + '/' + value });
    close(value);
  };

  function markObserverAway(id: string) {
    if (observer !== id || completed || observerAway) return;
    observerAway = true;
    if (openBtn) openBtn.disabled = false;
    if (result) result.textContent = 'Observer updates stopped. Your guess is saved. Keep waiting or open a new round.';
  }
  async function joinClass() {
    feed.length = 0; peers.clear(); paintFeed();
    if (classStatus) classStatus.textContent = 'Connecting to the MoQ relay…';
    const mod = await import('./hold-the-point/net').catch(() => null);
    if (mode !== 'live' || pageParked) return;
    if (!mod) { if (classStatus) classStatus.textContent = 'The class room could not load. You can still play on this computer.'; return; }
    room ??= new mod.ClassRoom({
      status: (s: ClassStatus, detail?: string) => {
        clearTimeout(peerPrompt);
        if (retryCrew) retryCrew.hidden = s !== 'offline';
        if (!classStatus) return;
        if (s === 'live') waitForCrew();
        classStatus.textContent = ({
          off: 'Not connected.',
          connecting: 'Connecting to the MoQ relay…',
          live: `Relay connected as ${room?.callsign}. Waiting for crew updates.`,
          offline: `${detail ?? 'The class room is offline.'} You can still play on this computer.`,
        } as Record<ClassStatus, string>)[s];
        root.dataset.sky = s;
        paintFeed();
      },
      station: () => {},
      event: (id: string, note: { kind: string; text: string }) => {
        const first = !peers.size;
        const newPeer = !peers.has(id);
        peers.set(id, performance.now());
        if (first) {
          if (retryCrew) retryCrew.hidden = true;
          clearTimeout(peerPrompt);
          if (classStatus) classStatus.textContent = 'Receiving crew updates.';
        }
        // Repaint for every newly heard station, not just the first, so the count stays right.
        if (newPeer) paintFeed();
        if (note.kind === 'score') { hear(note.text); return; }
        const [key, reading, timestamp] = note.text.split('/');
        if (!/^[a-f0-9-]{36}$/.test(key)) return;
        if (note.kind === 'round' && key === round && id === observer && observerAway) {
          observerAway = false;
          if (openBtn) openBtn.disabled = true;
          if (result) result.textContent = estimate === null ? 'Round open. Lock in your prediction.' : `Locked at ${estimate} ${fr.unit}. Waiting for the observer.`;
        }
        if (note.kind === 'round' && key !== round && !finished.has(key) && (!round || completed || (observer === 'local' && id < (room?.player ?? '')))) {
          begin(key, id);
          hear('A field round is open.');
        }
        if ((note.kind !== 'reading' && note.kind !== 'recent-reading') ||
            !/^\d+$/.test(reading) || Number(reading) > fr.max) return;
        const value = Number(reading);
        if (note.kind === 'recent-reading') {
          const at = Number(timestamp);
          const age = roomNow() - at;
          if (!Number.isSafeInteger(at) || age < -2_000 || age > recentReadingMs) return;
          if (!round && result && at > recentResultAt) {
            recentResultAt = at;
            result.textContent = `Last reading: ${value} ${fr.unit}. Waiting for a new round.`;
          }
        }
        if (observer === id && round === key && !completed) close(value);
      },
      leave: (id: string) => {
        peers.delete(id); paintFeed();
        if (!peers.size && room?.status === 'live' && classStatus) {
          classStatus.textContent = 'Relay connected. Waiting for crew updates.';
          waitForCrew();
        }
        markObserverAway(id);
      },
    }, '/api/games/moq-token', cfg.id) as unknown as Room;
    if (room.status === 'off' || room.status === 'offline') void room.start();
  }
  if (retryCrew) retryCrew.onclick = () => {
    retryCrew.hidden = true;
    room?.stop();
    void joinClass();
  };
  function leaveClass() {
    if (!round && recentResultAt && result) result.textContent = 'Waiting for an observer to open a round.';
    recentResultAt = 0;
    room?.stop(); room = null; peers.clear(); feed.length = 0; paintFeed();
    if (classStatus) classStatus.textContent = 'Not connected.';
    root.dataset.sky = 'off';
  }
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    const next = btn.dataset.mode === 'live' ? 'live' : 'missions';
    if (next === mode) return;
    mode = next;
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)));
    const live = $('[data-live]'); if (live) live.hidden = mode !== 'live';
    if (classPanel) classPanel.hidden = mode !== 'live';
    if (mode === 'live') void joinClass(); else leaveClass();
  }));
  window.addEventListener('pagehide', () => {
    pageParked = true;
    sound.stop();
    window.clearInterval(heartbeat);
    room?.stop();
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    pageParked = false;
    heartbeat = window.setInterval(sendHeartbeat, 1500);
    if (mode === 'live') void joinClass();
  });

  paintLevels(); showIdle(); resize();
  requestAnimationFrame(tick);
  return kit;
}
