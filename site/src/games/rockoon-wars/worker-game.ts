import { setupInvite } from '../room-invite';
// Rockoon Battle. Local and online play share the same simulation and animation.
// The Worker orders online actions; each browser plays the committed timeline.
import * as G from './logic.mjs';
import { centeredRelease, checkoutSummary, playDisplay, pointsLeft } from './play-display';
import { createRockoonSound, type Cue } from './sound';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';
import * as Room from './room.mjs';
import { claimSeat, loadSeat, saveSeat } from './seat.mjs';
import { Renderer, rocketSvg, type Scene } from './render';
import type { RoomLink, LinkStatus, RoomState } from './authority-net';

type Snap = { cs: string; joined: number; forecast?: { turn: number; high: boolean }; turns: Record<number, { angle: number; power: number; weapon: string }>; shops: Record<number, string[]> };
type Host = { seed: number; rounds: number; order: string[]; names: Record<string, string> };
type Match = ReturnType<typeof G.createMatch>;
type Field = NonNullable<Match['field']>;

/** At least three rounds, and one per crew, so every crew launches once from every slot. */
const roundsFor = (crews: number) => Math.max(3, crews);
const HOWTO_KEY = 'rockoon-battle:how-to-seen';
const FLIGHT_SPEED = 1.6; // path points are 1/60 s of game time; play a little faster than real
const LIFT_TIME = 1.1;
const TURN_MS = 15_000;
const METER_CYCLE_MS = 1500;
const BOOM_TIME = 0.45;
const SETTLE_TIME = 0.8; // the balloon's trip back down to its pad

const root = document.querySelector<HTMLElement>('[data-rw]');
if (root) start(root);

function start(root: HTMLElement) {
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const canvas = $<HTMLCanvasElement>('canvas');
  const overlay = $<HTMLDivElement>('[data-overlay]');
  const status = $<HTMLParagraphElement>('[data-status]');
  const net = $<HTMLParagraphElement>('[data-net]');
  const toast = $<HTMLDivElement>('[data-toast]');
  const hud = {
    launch: $<HTMLButtonElement>('[data-fire]'), air: $('[data-air]'), angle: $('[data-angle]'), power: $('[data-power]'), rocket: $('[data-rocket]'), rocketIcon: $('[data-rocket-icon]'),
    round: $('[data-round]'), controls: $('[data-controls]'), wait: $('[data-wait]'), now: $('[data-now]'),
  };
  const pauseBtn = $<HTMLButtonElement>('[data-pause]');
  const soundBtn = $<HTMLButtonElement>('[data-sound]');
  const quitBtn = $<HTMLButtonElement>('[data-quit]');
  const helpBtn = $<HTMLButtonElement>('[data-help]');
  const fullBtn = $<HTMLButtonElement>('[data-full]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = new Renderer(canvas, reduced);
  new ResizeObserver(() => view.resize()).observe(canvas);
  view.resize();

  // ---- state ----
  let mode: 'menu' | 'local' | 'online' = 'menu';
  let menuStep: 'home' | 'local' | 'online' | 'join' = 'home';
  let host: Host | null = null;
  let match: Match | null = null;
  const snaps = new Map<string, Snap>();
  let roomState: RoomState | null = null;
  let playedActions = 0;
  let mine: string[] = []; // the player ids this screen controls
  let link: RoomLink | null = null;
  let me = '';
  let paused = false;
  let howto = !seenHowto();
  /** This screen's balloon on the way up, then waiting at the release point (`held` seconds). */
  let ascent: { turn: number; elapsed: number; meterMs: number } | null = null;
  /** Another crew's balloon seen rising (from their `rising` flag): which turn, and since when. */
  let remoteRise: { key: string; since: number } | null = null;
  let anim: null | { phase: 'lift' | 'flight' | 'boom' | 'settle' | 'rest'; t: number; pos: number; path: number[][]; before: Field; after: Field; blast: ReturnType<typeof G.fire>['blast']; weapon: string; hit: ReturnType<typeof G.fire>['hit']; scored: boolean; shooter: number } = null;
  /** Each player's last shot this round, drawn faintly so they can correct for the wind. */
  let ghosts: { round: number; paths: Record<number, number[][]> } = { round: -1, paths: {} };
  let banner: null | { title: string; text: string } = null; // round or match results, until dismissed
  let shopPick: Record<string, string[]> = {}; // rockets being bought in the shop, by player id
  let drag: { x: number; y: number } | null = null;
  let announced = '';
  let menuNote = '';
  let netDetail = '';
  // The room this tab is in: from the link, or, after an in-page link (such as a help step) has
  // replaced the #room fragment, from this tab's session (see startOnline).
  let joinCode = new URLSearchParams(location.hash.slice(1)).get('room') ?? '';
  if (!joinCode) { try { joinCode = sessionStorage.getItem('rockoon-501-worker-room') ?? ''; } catch { /* storage blocked */ } }
  if (joinCode) menuStep = 'join';
  let lastTurnKey = '';
  let shotNote = ''; // what the last shot did, shown with the next turn

  function seenHowto() { try { return localStorage.getItem(HOWTO_KEY) === '1'; } catch { return false; } }
  function closeHowto() { howto = false; try { localStorage.setItem(HOWTO_KEY, '1'); } catch { /* private mode */ } render(); }
  helpBtn.addEventListener('click', () => { sound.stop(); howto = true; render(); });
  fullBtn.hidden = !document.fullscreenEnabled || !root.requestFullscreen;
  fullBtn.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === root) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch { say('Full screen is unavailable. You can keep playing here.'); }
  });
  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === root;
    fullBtn.setAttribute('aria-pressed', String(active));
    fullBtn.title = active ? 'Exit full screen' : 'Full screen';
    fullBtn.setAttribute('aria-label', fullBtn.title);
  });

  const sound = createRockoonSound(soundBtn);
  const cue = (name: Cue) => { if (!paused && !howto) sound.cue(name); };
  pauseBtn.addEventListener('click', () => togglePause());
  function togglePause() {
    // Online, the match runs on everyone's screens, so one player cannot pause it.
    if (mode === 'menu' || (mode === 'online' && !paused)) return;
    paused = !paused;
    if (paused) sound.stop();
    say(paused ? 'Paused.' : 'Playing again.');
    render();
  }
  // Leaving a match in progress takes a second tap, so a stray tap beside Pause is harmless.
  let quitArmed: ReturnType<typeof setTimeout> | undefined;
  quitBtn.addEventListener('click', () => {
    const inMatch = mode !== 'menu' && !!match && match.phase !== 'over';
    if (inMatch && !quitArmed) {
      quitBtn.dataset.armed = 'true';
      quitBtn.setAttribute('aria-label', 'Tap again to leave the match');
      say('Tap ⌂ again to leave this match.');
      quitArmed = setTimeout(disarmQuit, 3000);
      return;
    }
    disarmQuit();
    quit();
  });
  function disarmQuit() {
    clearTimeout(quitArmed); quitArmed = undefined;
    delete quitBtn.dataset.armed;
    quitBtn.setAttribute('aria-label', quitBtn.title || 'Leave');
  }

  function say(text: string, repeat = false) {
    if (text === announced) {
      if (!repeat) return;
      // The same words again (a second "Missed by 10 m"): clear first so screen readers repeat them.
      status.textContent = '';
      requestAnimationFrame(() => { status.textContent = text; });
      return;
    }
    announced = text;
    status.textContent = text;
  }
  const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // ---- the shared move path ----
  const snapOf = (id: string) => snaps.get(id)!;
  const waitingOn = (): ReturnType<typeof Room.nextAction> | null => {
    if (!match || !host) return null;
    if (mode !== 'online') return Room.nextAction(match, host, snaps);
    if (!roomState) return null;
    const committed = roomState.actions[playedActions];
    if (committed) return committed;
    const waiting = roomState.waiting;
    if (waiting.kind !== 'wait') return waiting;
    if (link?.pending('fire', playedActions)) return { ...waiting, sent: true };
    if (link?.pending('shop', playedActions)) return { ...waiting, ids: waiting.ids.filter(id => id !== me) };
    return waiting;
  };
  const myTurn = () => {
    const a = waitingOn();
    return !!a && a.kind === 'wait' && !a.sent && match!.phase === 'play' && mine.includes(a.ids[0]);
  };
  const shooter = () => match!.field!.units[match!.turn];

  const display = playDisplay(root);
  const meterPosition = () => 1 - 4 * Math.abs(((ascent?.meterMs ?? 0) % METER_CYCLE_MS) / METER_CYCLE_MS - 0.5);
  let localClock: { turn: number; until: number } | undefined;
  function turnClock() {
    if (!match || match.phase !== 'play') return;
    if (mode === 'online') {
      return roomState?.actions.length === playedActions && !roomState.awaitingReady && roomState.deadline
        ? { turn: match.log.length, until: roomState.deadline } : undefined;
    }
    return localClock?.turn === match.log.length ? localClock : undefined;
  }

  /** Runs every committed action that is ready. Shots animate one at a time. */
  function step() {
    if (!match || !host || anim || paused || banner) return render();
    for (let guard = 0; guard < 50; guard++) {
      if (mode === 'local') Room.commit(match, host, snaps, [], host.order[0], (turnClock()?.until ?? Infinity) <= Date.now());
      const action = waitingOn();
      if (!action || action.kind === 'wait' || action.kind === 'over') break;
      if (mode === 'online') playedActions++;
      if (action.kind === 'fire') {
        const before = structuredClone(match.field!) as Field;
        before.units[match.turn].angle = action.shot.angle;
        const shooterIndex = match.turn;
        // Skip the climb animation when this screen has already shown the balloon at the top:
        // its own ascent, or another crew's balloon seen rising for the whole climb.
        const turnKey = `${match.round}:${match.log.length}`;
        const remoteTop = remoteRise?.key === turnKey && performance.now() - remoteRise.since >= LIFT_TIME * 1000;
        const staged = (ascent?.turn === match.log.length && ascent.elapsed >= LIFT_TIME) || remoteTop;
        clearAscent();
        remoteRise = null;
        const result = Room.apply(match, action) as ReturnType<typeof G.fire>;
        if (ghosts.round !== match.round) ghosts = { round: match.round, paths: {} };
        ghosts.paths[shooterIndex] = result.path;
        // match.field is the same object until the next round starts, so keep a copy to draw.
        anim = { phase: staged ? 'flight' : 'lift', t: 0, pos: 0, path: result.path, before, after: match.field!, blast: result.blast, weapon: result.weapon, hit: result.hit, scored: false, shooter: shooterIndex };
        drag = null;
        if (staged) cue('release');
        return render();
      }
      if (action.kind === 'shop' || action.kind === 'skip') {
        clearAscent();
        remoteRise = null;
        Room.apply(match, action); shopPick = {};
        if (action.kind === 'skip') {
          shotNote = 'Turn skipped.';
          display.lastShot(shotNote);
          if (match.phase !== 'play') { showRoundResult(); break; }
        }
        continue;
      }
      break;
    }
    render();
  }

  const onlineReady = () => mode !== 'online' || link?.status === 'live';
  const turnNow = () => mode === 'online' && link ? link.now() : Date.now();
  const canAct = () => !(mode === 'online' && roomState?.awaitingReady) && (turnClock()?.until ?? Infinity) > turnNow() && onlineReady() && myTurn() && !anim && !paused && !banner && !howto;

  function clearAscent() {
    ascent = null;
  }

  function fireNow() {
    if (!match || !canAct()) return;
    const id = host!.order[match.turn];
    if (!ascent) {
      ascent = { turn: match.log.length, elapsed: 0, meterMs: 0 };
      link?.send({ kind: 'rise', version: playedActions });
      cue('lift');
      say('Balloon rising.', true);
      renderHud();
      return;
    }
    if (ascent.elapsed < LIFT_TIME) return;
    const u = shooter();
    u.weapon = G.readyWeapon(match, match.turn);
    const position = meterPosition();
    const offset = centeredRelease(position) ? 0 : Math.round(position * 12);
    const shot = { angle: Math.max(0, Math.min(180, u.angle + offset)), power: u.power, weapon: u.weapon };
    if (mode === 'online') link?.send({ kind: 'fire', version: playedActions, shot });
    else snapOf(id).turns[match.log.length] = shot;
    step();
  }

  // ---- the animation loop: always running, so the sky, clouds and effects move smoothly ----
  let last = performance.now();
  function frame(now: number) {
    requestAnimationFrame(frame);
    const frameMs = now - last;
    const dt = Math.min(0.05, frameMs / 1000);
    last = now;
    const held = paused || (howto && mode === 'local');
    if (anim && !held) advance(dt);
    if (ascent && !held && ascent.elapsed < LIFT_TIME) {
      ascent.elapsed = Math.min(LIFT_TIME, ascent.elapsed + dt);
      if (ascent.elapsed === LIFT_TIME) {
        cue('ready');
        say('Balloon ready. Release rocket.', true);
        renderHud();
      }
    } else if (ascent && canAct()) {
      ascent.meterMs += frameMs;
    }
    const ready = !!ascent && ascent.elapsed >= LIFT_TIME && canAct();
    const climb = ascent && ascent.elapsed < LIFT_TIME && canAct() ? ascent.elapsed / LIFT_TIME : undefined;
    display.release(ready ? meterPosition() : undefined, climb);
    if (host && match?.phase === 'play' && !anim) {
      if (mode === 'online' && !banner && !howto && roomState?.awaitingReady && myTurn() && !link?.pending('ready', playedActions)) {
        link?.send({ kind: 'ready', version: playedActions });
      }
      if (mode === 'local' && !turnClock() && !banner && !howto) {
        localClock = { turn: match.log.length, until: Date.now() + TURN_MS };
      }
      const clock = turnClock();
      if (clock && held && mode === 'local') clock.until += frameMs;
      const remaining = clock ? clock.until - turnNow() : undefined;
      display.timer(remaining, TURN_MS);
      if (remaining !== undefined && remaining <= 0 && mode === 'local' && !held && !banner) {
        say('Time expired. Turn passed to the next crew.', true);
        step();
      }
    } else display.timer(undefined, TURN_MS);
    view.draw(scene(), held ? 0 : dt, sceneSeed());
  }
  requestAnimationFrame(frame);

  const sceneSeed = () => (match ? (match.seed + match.round) >>> 0 : 7);

  function advance(dt: number) {
    const a = anim!;
    a.t += dt;
    if (a.phase === 'lift') {
      if (a.t >= LIFT_TIME) { a.phase = 'flight'; a.t = 0; cue('release'); renderHud(); }
    } else if (a.phase === 'flight') {
      const prev = Math.floor(a.pos);
      a.pos = Math.min(a.path.length - 1, a.pos + dt * G.FLIGHT_SAMPLES_PER_SECOND * (reduced ? 4 : FLIGHT_SPEED));
      for (let i = prev + 1; i <= Math.floor(a.pos); i += 2) view.trailPuff(a.path[i][0], a.path[i][1]);
      if (!a.scored && a.hit.points && a.pos >= a.hit.at) {
        a.scored = true;
        hitFeedback(a);
      }
      if (a.pos >= a.path.length - 1) {
        a.phase = 'boom'; a.t = 0;
        if (a.blast) { view.boom(a.blast.x, a.blast.y, a.blast.r, !a.blast.air); cue('impact'); }
        if (!a.scored) hitFeedback(a);
      }
    } else if (a.phase === 'boom' && a.t >= (a.blast ? BOOM_TIME : 0.2)) { a.phase = 'settle'; a.t = 0; }
    else if (a.phase === 'settle' && a.t >= SETTLE_TIME) { a.phase = 'rest'; a.t = 0; }
    else if (a.phase === 'rest' && a.t >= 0.35) finishShot();
  }

  function hitFeedback(a: NonNullable<typeof anim>) {
    const { hit } = a;
    const shooter = match!.players[a.shooter];
    const checkout = hit.points > 0 && !hit.bust && pointsLeft(shooter.score) === 0;
    if (hit.points) cue(hit.bust ? 'bust' : checkout ? 'checkout' : 'point');
    const [x, y] = a.path[Math.min(a.path.length - 1, Math.floor(hit.points ? hit.at : a.pos))];
    const label = checkout ? 'Checkout!' : hit.bust ? 'Bust' : hit.points ? `−${hit.points}` : 'No score';
    view.float(x, y + 16, label, hit.bust ? '#ff9ea9' : '#ffdd87');
  }

  /** What the canvas shows right now, including a shot in progress. */
  function scene(): Scene | null {
    if (!match?.field) return null;
    const names = match.players.map(p => p.name), colors = match.players.map(p => p.color);
    if (anim) {
      const { before, after, phase, t, shooter } = anim;
      // Up to the release point, then (once the rocket has landed or flown off) gently back
      // down to the pad, where the next rocket is loaded.
      const back = Math.min(1, t / SETTLE_TIME);
      const lift = phase === 'lift' ? Math.min(1, t / LIFT_TIME)
        : phase === 'settle' ? 1 - back * back * (3 - 2 * back)
        : phase === 'rest' ? 0 : 1;
      const landed = phase === 'settle' || phase === 'rest';
      // The crater (and any pads it moved) appears the moment the rocket hits, not after the blast.
      const reshaped = landed || phase === 'boom';
      const pads = reshaped ? after.units : before.units;
      const units = pads.map((pad, i) => {
        if (i !== shooter) return pad;
        const start = G.balloonPosition(before.units[i], before.wind, 1);
        return landed
          ? { ...pad, x: pad.x + (start.x - pad.x) * lift, y: pad.y + (start.y - pad.y) * lift }
          : { ...pad, ...G.balloonPosition(before.units[i], before.wind, lift) };
      });
      const away = phase === 'flight' || phase === 'boom' || phase === 'settle';
      return { ...before, terrain: reshaped ? after.terrain : before.terrain, pads, units, colors, names, released: away ? shooter : undefined, active: -1, preview: null, drag: null,
        shot: phase === 'flight' ? { path: anim.path, pos: anim.pos } : null };
    }
    const act = canAct() && match.phase === 'play';
    const pads = match.field.units;
    // This screen's balloon climbing, or another crew's balloon they have told us is rising.
    let progress = ascent ? ascent.elapsed / LIFT_TIME : 0;
    if (!ascent && match.phase === 'play' && host) {
      const owner = host.order[match.turn];
      const key = `${match.round}:${match.log.length}`;
      if (!mine.includes(owner) && roomState?.rising === owner && roomState.actions.length === playedActions) {
        if (remoteRise?.key !== key) remoteRise = { key, since: performance.now() };
        progress = Math.min(1, (performance.now() - remoteRise.since) / (LIFT_TIME * 1000));
      } else if (remoteRise?.key === key) remoteRise = null;
    }
    const units = progress > 0 ? pads.map((u, i) => i === match!.turn
      ? { ...u, ...G.balloonPosition(u, match!.field!.wind, progress) } : u) : pads;
    return {
      terrain: match.field.terrain, pads, units, wind: match.field.wind, colors, names,
      active: match.phase === 'play' ? match.turn : -1,
      preview: act ? G.aimPreview(match, 40) : null,
      drag: act ? drag : null, shot: null,
      ghost: act && ghosts.round === match.round ? ghosts.paths[match.turn] ?? null : null,
    };
  }
  function finishShot() {
    const { blast, weapon, hit, shooter } = anim!;
    const opponent = hit.opponent === undefined ? undefined : match!.players[hit.opponent]?.name;
    const score = checkoutSummary(hit, match!.players[shooter], opponent);
    const impact = blast?.air ? '' : blast?.cutDepth
      ? `${G.WEAPON[weapon].name} impact: ${G.WEAPON[weapon].impact.name.toLowerCase()}.`
      : blast ? 'Hit bedrock.' : '';
    const moved = blast?.moved.map(({ crew }) => match!.players[crew].name) ?? [];
    const pads = moved.length === 1 ? `${moved[0]}'s launch pad moved.`
      : moved.length ? `Launch pads moved for ${moved.join(', ')}.` : '';
    shotNote = [score, impact, pads].filter(Boolean).join(' ');
    display.lastShot(shotNote);
    anim = null;
    if (match!.phase !== 'play') showRoundResult();
    say(shotNote, true);
    step();
  }

  function showRoundResult() {
    const top = match!.winners.map(i => match!.players[i].name);
    const title = match!.phase === 'over'
      ? (top.length > 1 ? `${top.join(' and ')} share the win!` : `${top[0]} wins!`)
      : `Round ${match!.round} complete`;
    banner = { title, text: [shotNote, match!.phase === 'shop' ? 'Each crew gets 100 credits for the next round.' : ''].filter(Boolean).join(' ') };
  }

  // ---- the HTML around the canvas (changed only when the game changes, never per frame) ----
  function render() {
    // For checking that online players stay in step: how many turns, and a hash of the match.
    root.dataset.turns = match ? String(match.log.length) : '';
    root.dataset.fp = match && !anim ? G.fingerprint(match) : '';
    root.dataset.mode = mode;
    pauseBtn.disabled = mode === 'online';
    if (pauseBtn.getAttribute('aria-pressed') !== String(paused)) {
      pauseBtn.innerHTML = icon(paused ? 'play' : 'pause');
      pauseBtn.setAttribute('aria-pressed', String(paused));
    }
    pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    pauseBtn.title = mode === 'online' ? 'An online match cannot be paused' : paused ? 'Resume (P)' : 'Pause (P)';
    renderHud();
    renderOverlay();
    turnToast();
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-forecast]')) {
    button.addEventListener('click', () => {
      if (!match || match.phase !== 'play') return;
      const id = mode === 'online' ? me : mine[match.turn];
      if (!snaps.has(id)) return;
      // Forecasts stay on this screen: the Worker room protocol has no message for them yet.
      snapOf(id).forecast = { turn: match.log.length, high: button.dataset.forecast === 'high' };
      renderHud();
    });
  }

  function renderHud() {
    const playing = match?.phase === 'play';
    const turn = playing ? match!.turn : -1;
    const u = playing ? shooter() : null;
    const p = turn >= 0 ? match!.players[turn] : null;
    const field = anim?.before ?? match?.field;
    const pad = anim ? anim.before.units[anim.shooter] : u;
    hud.air.hidden = !pad;
    $('[data-pressure]').hidden = !pad;
    if (field && pad) {
      const ground = pad.y * G.METRES_PER_PIXEL;
      const release = ground + G.LIFT * G.METRES_PER_PIXEL;
      const wind = field.wind === 0 ? 'calm' : `${Math.abs(field.wind)}/10 ${field.wind < 0 ? 'left' : 'right'}`;
      hud.air.textContent = `Simulated wind · ${wind} | Standard pressure · pad ${ground} m: ${Math.round(G.pressureHpa(ground))} hPa → release ${release} m`;
      const forecasts = [...snaps.values()].map(s => s.forecast).filter(f => f?.turn === match?.log.length);
      const actual = Math.round(G.pressureHpa(release));
      const correct = forecasts.filter(f => f?.high === (actual >= 900)).length;
      $('[data-forecast-result]').textContent = forecasts.length ? `Release pressure: ${actual} hPa. Correct crew forecasts: ${correct}/${forecasts.length}.` : '';

    }
    hud.angle.textContent = u ? `${u.angle}°` : '—';
    hud.power.textContent = u ? String(u.power) : '—';
    if (u && p) {
      // An empty rocket can't launch: show (and send) the free Scout instead.
      u.weapon = G.readyWeapon(match!, turn);
      const n = p.ammo[u.weapon as keyof typeof p.ammo];
      const rocket = G.WEAPON[u.weapon];
      hud.rocket.textContent = `${rocket.name}${n === Infinity ? '' : ` ×${n}`}`;
      hud.rocket.title = rocket.impact.name;
      if (hud.rocketIcon.dataset.w !== u.weapon) { hud.rocketIcon.innerHTML = rocketSvg(u.weapon, 30); hud.rocketIcon.dataset.w = u.weapon; }
    }
    hud.round.textContent = match ? `Round ${Math.max(1, match.round)}` : '';
    const board = match ? match.players.map((pl, i) => {
      const cls = i === turn && !anim ? 'now' : '';
      return `<li${cls ? ` class="${cls}" aria-current="true"` : ''} style="--c:${pl.color}"><b>${esc(pl.name)}</b><span class="cr" title="Credits">${icon('credit', 15)}<span class="sr-only">Credits</span> ${pl.credits}</span><span class="pt">${pointsLeft(pl.score)} <span class="left">left</span></span></li>`;
    }).join('') : '';
    display.players(board);
    const act = canAct();
    for (const b of hud.controls.querySelectorAll('button')) (b as HTMLButtonElement).disabled = !act;
    root.dataset.playing = String(playing || !!anim);
    const rising = !!ascent && ascent.elapsed < LIFT_TIME;
    display.shotStep(anim ? (anim.phase === 'lift' ? 0 : anim.phase === 'flight' ? 1 : 2)
      : playing ? (ascent && !rising ? 1 : 0) : undefined);
    display.phase(howto || banner ? '' : paused ? 'Paused' : anim ? 'Shot in play'
      : playing ? (!act ? 'Waiting' : rising ? 'Balloon rising' : ascent ? 'Ready to release' : 'Your turn')
      : match?.phase === 'shop' ? 'Shop' : '');
    const label = rising ? 'Balloon rising…' : ascent ? 'Release rocket' : 'Launch balloon';
    if (hud.launch.textContent !== label) hud.launch.textContent = label;
    hud.launch.setAttribute('aria-disabled', String(!act || rising));
    // When it is not this screen's turn, the controls make way for a short note.
    let wait = '';
    if (anim || (playing && !act)) {
      const a = waitingOn();
      if (anim) wait = anim.phase === 'lift' ? 'Balloon rising…' : 'Rocket released';
      else if (!onlineReady()) wait = netDetail || 'Reconnecting…';
      else if (paused) wait = 'Paused';
      else if (a?.kind === 'wait' && a.sent) wait = 'Sending the shot…';
      else if (a?.kind === 'wait' && !mine.includes(a.ids[0])) wait = roomState?.rising === a.ids[0] ? `${p!.name}'s balloon is up…` : `Waiting for ${p!.name}…`;
    }
    hud.controls.dataset.wait = wait ? 'true' : 'false';
    hud.wait.textContent = wait;
    const now = playing && act && p ? (rising ? 'Wait for the balloon to reach the top.' : ascent
      ? 'Press Release rocket when the marker is in the center.'
      : `${p.name}: aim at another crew, then press Launch balloon.`)
      : playing && wait ? wait
      : match?.phase === 'shop' && !banner && !howto ? 'Each crew chooses rockets, then presses Done.'
      : '';
    if (hud.now.textContent !== now) hud.now.textContent = now;
  }

  /** A big, short "whose turn" card when the turn changes. */
  function turnToast() {
    const playing = !!match?.field && match.phase === 'play' && !anim && !banner && !howto;
    const key = playing ? `${match!.round}:${match!.log.length}` : '';
    if (!key || key === lastTurnKey) return;
    lastTurnKey = key;
    const p = match!.players[match!.turn];
    const mineNow = mine.includes(host!.order[match!.turn]);
    const text = mode === 'online' ? (mineNow ? `Your turn, ${p.name}!` : `${p.name}'s turn`) : `${p.name}'s turn`;
    // The last shot's result rides along under the name, so a miss note is seen, not lost.
    const note = shotNote; shotNote = '';
    toast.innerHTML = esc(text) + (note ? `<small>${esc(note)}</small>` : '');
    toast.style.setProperty('--c', p.color);
    say(`${note ? note + ' ' : ''}${mineNow ? `Your turn: ${p.name}` : `Waiting for ${p.name}`}`);
    if (mineNow) cue('turn');
    toast.getAnimations().forEach(a => a.cancel());
    toast.animate(reduced
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'translate(-50%, -14px) scale(.9)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, -8px) scale(.98)' }],
      { duration: note ? 2600 : 1500, easing: 'ease-out', fill: 'forwards' });
  }

  function renderOverlay() {
    let html = '', kind = '';
    if (howto) { kind = 'howto'; html = howtoHtml(); }
    else if (paused) { kind = 'pause'; html = `<h3>Paused</h3><div class="row"><button type="button" class="go big" data-act="resume">${icon('play')} Keep playing</button></div>`; }
    else if (mode === 'menu') { kind = 'menu'; html = menuHtml(); }
    else if (mode === 'online' && !host) { kind = 'lobby'; html = lobbyHtml(); }
    else if (banner) { kind = 'banner'; html = `<h3>${esc(banner.title)}</h3><p>${esc(banner.text)}</p>${scoresHtml()}<div class="row"><button type="button" class="go big" data-act="banner">${match?.phase === 'over' ? 'Back to the start' : 'Next round'}</button></div>`; }
    else if (match && !anim && match.phase === 'shop') { kind = 'shop'; html = shopHtml(); }
    const changedPanel = overlay.dataset.kind !== kind;
    const focusWasInside = overlay.contains(document.activeElement);
    overlay.hidden = !html;
    overlay.dataset.kind = kind;
    canvas.inert = !!html;
    if (overlay.dataset.html !== html) {
      const focused = focusWasInside ? (document.activeElement as HTMLElement).dataset.act : null;
      const inviteWasOpen = overlay.querySelector<HTMLDetailsElement>('[data-worker-invite]')?.open ?? false;
      const inviteFocus = focusWasInside ? document.activeElement?.closest('[data-worker-invite]') : null;
      const inviteControl = inviteFocus && document.activeElement?.matches('[data-invite-link], [data-copy-invite], summary')
        ? document.activeElement.tagName.toLowerCase() : null;
      overlay.innerHTML = html ? `<div class="panel">${html}</div>` : '';
      overlay.dataset.html = html;
      const invite = overlay.querySelector<HTMLDetailsElement>('[data-worker-invite]');
      if (invite && link) {
        const url = new URL(location.pathname, location.origin);
        url.searchParams.set('mode', 'worker');
        url.hash = new URLSearchParams({ room: link.room }).toString();
        setupInvite(invite, url);
        invite.open = inviteWasOpen;
      }
      if (html && (focusWasInside || (changedPanel && root.contains(document.activeElement)))) {
        const target = (inviteControl && invite?.querySelector<HTMLElement>(inviteControl)) || (focused && overlay.querySelector<HTMLElement>(`[data-act="${focused}"]:not(:disabled)`)) || overlay.querySelector<HTMLElement>('input, .go:not(:disabled), button:not(:disabled)');
        target?.focus({ preventScroll: true });
      } else if (!html && (focusWasInside || root.contains(document.activeElement))) canvas.focus({ preventScroll: true });
    }
  }

  function howtoHtml() {
    // The key steps from the page's step-by-step instructions (steps.mjs), with their numbers.
    const pick = ['wind', 'aim', 'launch'].map(id => [STEPS.findIndex(s => s.id === id), STEPS.find(s => s.id === id)!] as const);
    return `<h3>How to play</h3>
      <ol class="steps">
        ${pick.map(([i, s]) => `<li><span class="pic">${icon(s.pic, 34)}</span><b>Step ${i + 1}: ${esc(s.title)}</b><span>${esc(s.text)}</span></li>`).join('')}
      </ol>
      <p class="small"><a href="#game-debrief">Open the 501 lesson</a></p>
      <div class="row"><button type="button" class="go big" data-act="howto">Got it!</button></div>`;
  }

  function menuHtml() {
    if (menuStep === 'local') return `<h3>How many players?</h3><p>Take turns on this computer.</p>
      <div class="row">${[2, 3, 4].map(n => `<button type="button" class="go big num" data-act="local" data-n="${n}">${n}</button>`).join('')}</div>
      <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    if (menuStep === 'online') return `<h3>Play online</h3><p>Each player uses their own computer or tablet.</p>
      <div class="row"><button type="button" class="go big" data-act="create">Make a room</button><button type="button" class="go big" data-act="to-join">Join a room</button></div>
      <p class="small">The game server runs these rooms. For the public lobby or an end-to-end encrypted private room, <a href="${esc(location.pathname)}#online">open the regular game</a>.</p>
      <p class="small">${esc(menuNote)}</p>
      <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    if (menuStep === 'join') {
      return `<h3>Join a room</h3><p>Type the 5-letter code your friend sees.</p>
        <div class="row"><input data-code class="code-in" aria-label="Room code" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABC12" value="${esc(joinCode)}" /></div>
        <div class="row"><button type="button" class="go big" data-act="join">Join</button></div>
        <p class="small" role="alert">${esc(menuNote)}</p>
        <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    }
    return `<div class="logo">${patch('rockoon', 'Rockoon Battle')}</div><h3 class="title">Rockoon Battle</h3>
      <p>Score on another crew’s balloon or pad. Start on 501 and reach exactly zero to win.</p>
      <div class="row col"><button type="button" class="go big" data-act="to-local">${icon('crew')} Play on this computer</button><button type="button" class="go big alt" data-act="to-online">${icon('globe')} Play online</button></div>`;
  }

  const lobbyTickets = new Map<string, string>();
  /** A ticket this tab sent for a room before its seat was saved (see startOnline). */
  const PENDING = 'rockoon-501-worker-pending:';
  // Stored as `create:<ticket>` or `join:<ticket>`: a reload repeats the same request with the same
  // ticket, which the room answers with the seat it already gave that ticket.
  const pendingRequest = (store: Storage | undefined, code: string) => {
    let value: string | null = null;
    try { value = store?.getItem(PENDING + code) ?? null; } catch { /* storage blocked */ }
    const m = /^(create|join):([0-9a-f]{48})$/.exec(value ?? '');
    return m ? { create: m[1] === 'create', ticket: m[2] } : null;
  };
  const pendingTicket = (store: Storage | undefined, code: string) => pendingRequest(store, code)?.ticket ?? null;
  const clearPending = (store: Storage | undefined, code: string) => {
    try { store?.removeItem(PENDING + code); } catch { /* storage blocked */ }
    releaseTicket?.(); releaseTicket = null; heldTicketId = '';
  };
  /** Gives up this tab's hold on a pending ticket (see holdTicket). */
  let releaseTicket: (() => void) | null = null;
  let heldTicketId = '';
  const heldTicket = (ticket: string) => !!releaseTicket && heldTicketId === ticket;
  /** Holds a Web Lock on a pending ticket, or null if another tab holds it. No Web Locks: assume ours. */
  const holdTicket = (ticket: string): Promise<(() => void) | null> => {
    const locks = seatLocks();
    if (typeof locks?.request !== 'function') return Promise.resolve(() => {});
    return new Promise(resolve => {
      let release = () => {};
      const held = new Promise<void>(r => { release = r; });
      locks.request(PENDING + ticket, { ifAvailable: true }, lock => {
        if (!lock) { resolve(null); return; }
        resolve(() => release());
        return held;
      }).catch(() => resolve(() => {}));
    });
  };
  const excludedPlayers = new Set<string>();
  let lobbyNotice = '';
  const selectedPlayers = () => [me, ...(roomState?.people ?? [])
    .filter(({ player }) => player !== me && !excludedPlayers.has(player)).map(({ player }) => player)].slice(0, G.MAX_PLAYERS);

  function lobbyHtml() {
    if (!link || link.status !== 'live' || !roomState) {
      const offline = link?.status === 'offline';
      return offline
        ? joinedByCode && /closed or does not exist/.test(netDetail)
          ? `<h3>No room with that code</h3><p>Check the code with your friend. If they made a private room, ask them for the full invite link instead.</p><div class="row"><a class="go big" href="${esc(`${location.pathname}#room=${link?.room ?? ''}`)}">Try another code</a><button type="button" data-act="offline-local">${icon('crew')} Play on this computer</button></div>`
          : `<h3>Online play is not working right now</h3><p>${esc(netDetail || 'We could not reach the game server.')}</p><div class="row"><button type="button" class="go big" data-act="offline-local">${icon('crew')} Play on this computer</button></div>`
        : `<h3>Connecting…</h3><div class="row"><button type="button" data-act="quit">Cancel</button></div>`;
    }
    const people = roomState!.people;
    const creator = roomState!.creator === me;
    const selected = selectedPlayers();
    const list = people.map(({ player, callsign }) => `<li>${esc(callsign)}${player === me ? ' (you)' :
      creator ? ` <button type="button" data-act="pick-player" data-player="${esc(player)}" aria-pressed="${selected.includes(player)}"
        ${!selected.includes(player) && !excludedPlayers.has(player) ? 'disabled' : ''}>${excludedPlayers.has(player) ? 'Include' : selected.includes(player) ? 'Exclude' : 'Waiting for a slot'}</button>
        <button type="button" data-act="remove-player" data-player="${esc(player)}" aria-label="Remove ${esc(callsign)} from the lobby">Remove</button>` : ''}</li>`).join('');
    const canStart = creator && selected.length >= 2;
    const code = esc(link.room).split('').map(c => `<span>${c}</span>`).join('');
    const encryptedGame = esc(location.pathname);
    return `<p class="t-label">Room code</p><p class="bigcode" aria-label="Room code ${esc(link.room.split('').join(' '))}">${code}</p>
      <p>${creator ? 'Send the invite link to your friends. Choose who plays, then start. Each turn has 15 seconds.' : 'You are in! Waiting for the room maker to press Start.'}</p>
      <p>Anyone with the link or code can join. The game server processes your moves. For end-to-end encryption, <a href="${encryptedGame}#online">open the regular Rockoon game</a> and make a private room there.</p>
      <details data-worker-invite><summary>Share room invite</summary>
        <label>Invite link <input readonly data-invite-link /></label>
        <button type="button" data-copy-invite>Copy link</button>
        <canvas aria-label="Room invite QR code" role="img"></canvas>
      </details>
      <ol class="people" aria-label="Players here">${list}</ol><p role="status">${esc(lobbyNotice)}</p>
      <div class="row">${creator ? `<button type="button" class="go big" data-act="start"${canStart ? '' : ' disabled'}>${canStart ? `${icon('start')} Start` : 'Waiting for a friend…'}</button>` : ''}
      <button type="button" data-act="quit">Leave</button></div>`;
  }

  function scoresHtml() {
    return `<ol class="round-scores" aria-label="Standings">${[...match!.players].sort((a, b) => b.score - a.score)
      .map(p => `<li><h4><i style="background:${p.color}" aria-hidden="true"></i>${esc(p.name)}</h4><dl><div><dt>Left</dt><dd>${pointsLeft(p.score)}</dd></div><div><dt>Scored</dt><dd>${p.score}</dd></div><div><dt>Credits</dt><dd>${p.credits}</dd></div></dl></li>`).join('')}</ol>`;
  }

  function shopHtml() {
    if (!onlineReady()) return `<h3>Choose rockets</h3><p>${esc(netDetail || 'Reconnecting…')}</p>`;
    const a = waitingOn();
    if (a?.kind !== 'wait') return '';
    const id = a.ids.find(x => mine.includes(x));
    if (!id) return a.sent || !a.ids.length
      ? `<h3>Choose rockets</h3><p>Everyone is done. Starting the round…</p>`
      : `<h3>Choose rockets</h3><p>Waiting for ${esc(a.ids.map(x => host!.names[x]).join(', '))} to finish shopping.</p>`;
    const i = host!.order.indexOf(id), p = match!.players[i];
    const picks = shopPick[id] ?? [];
    const credits = p.credits - picks.reduce((s, w) => s + G.WEAPON[w].price, 0);
    const cards = G.WEAPONS.filter(w => w.price).map(w => {
      const have = p.ammo[w.id as keyof typeof p.ammo] + picks.filter(x => x === w.id).length * w.pack;
      const poor = credits < w.price;
      return `<li class="card${poor ? ' poor' : ''}">${rocketSvg(w.id, 48)}<b>${esc(w.name)}</b><span class="say">${esc(`Ground impact · ${w.impact.name}`)}</span>
        <span class="price">${w.pack} for ${w.price} credits</span><span class="have">You have ${have}</span>
        <button type="button" data-act="buy" data-w="${w.id}"${poor ? ' disabled' : ''} aria-label="Buy ${w.pack} ${esc(w.name)} for ${w.price} credits">${poor ? 'Not enough' : 'Buy'}</button></li>`;
    }).join('');
    return `<h3><span class="dot" style="background:${p.color}"></span>${esc(p.name)}'s shop</h3><p class="wallet">${icon('credit')} ${credits} credits to spend</p>
      <ul class="shop">${cards}</ul>
      <div class="row">${picks.length ? '<button type="button" data-act="undo">↩ Undo</button>' : ''}<button type="button" class="go big" data-act="done" data-id="${id}">Done ✓</button></div>`;
  }

  function joinTyped() {
    joinCode = overlay.querySelector<HTMLInputElement>('[data-code]')?.value ?? '';
    // Easy entry: ignore spaces and dashes, any case, and the look-alikes O/0 and I/1 are never used.
    const code = joinCode.toUpperCase().replace(/[\s-]/g, '');
    if (!Room.ROOM_CODE.test(code)) { menuNote = 'Room codes have 5 letters and numbers, like K7QX2.'; return renderOverlay(); }
    menuNote = '';
    // A Join pressed while the page is still reopening its saved seat replaces that attempt.
    if (resumeAttempt && resumeAttempt === joinAttempt) { joinAttempt++; joining = false; }
    joinedByCode = true;
    void startOnline(code, false);
  }

  overlay.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.target as HTMLElement).matches('[data-code]')) { e.preventDefault(); joinTyped(); }
  });
  overlay.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'howto') closeHowto();
    else if (act === 'resume') togglePause();
    else if (act === 'to-local') { menuStep = 'local'; render(); }
    else if (act === 'to-online') { menuStep = 'online'; menuNote = ''; render(); }
    else if (act === 'to-join') { menuStep = 'join'; menuNote = ''; render(); }
    else if (act === 'back') { joinAttempt++; joining = false; menuStep = menuStep === 'join' ? 'online' : 'home'; menuNote = ''; render(); }
    else if (act === 'local') startLocal(Number(btn.dataset.n));
    else if (act === 'create') { joinedByCode = false; void startOnline(newServerRoomCode(), true); }
    else if (act === 'join') joinTyped();
    else if (act === 'pick-player' && roomState?.creator === me) {
      const player = btn.dataset.player!;
      if (!excludedPlayers.delete(player)) excludedPlayers.add(player);
      render();
    }
    else if (act === 'remove-player' && roomState?.creator === me) link?.send({ kind: 'remove', player: btn.dataset.player! });
    else if (act === 'start') hostStart();
    else if (act === 'offline-local') quit('local');
    else if (act === 'quit') quit();
    else if (act === 'banner') { banner = null; if (match?.phase === 'over') quit(); else step(); }
    else if (act === 'buy' || act === 'undo') {
      const a = waitingOn();
      const id = a?.kind === 'wait' ? a.ids.find(x => mine.includes(x)) : undefined;
      if (!id) return;
      const list = (shopPick[id] ??= []);
      if (act === 'undo') list.pop(); else list.push(btn.dataset.w!);
      render();
    } else if (act === 'done') {
      const id = btn.dataset.id!;
      const waiting = waitingOn();
      if (!onlineReady() || waiting?.kind !== 'wait' || !mine.includes(id) || !waiting.ids.includes(id)) return;
      const buys = shopPick[id] ?? [];
      if (mode === 'online') link?.send({ kind: 'shop', version: playedActions, buys: [...buys] });
      else snapOf(id).shops[match!.round + 1] = buys;
      step();
    }
  });

  const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  // PUBLC is the encrypted game's public lobby, so a typed PUBLC never reaches a server room.
  const newServerRoomCode = () => { let code; do code = Room.newRoomCode(cryptoRandom); while (code === 'PUBLC'); return code; };
  /** Arrived from the regular game's Join with a bare room code (see the startup block). */
  let joinedByCode = false;
  const bringIntoView = () => {
    const r = root.getBoundingClientRect();
    if (Math.abs(r.top) > 4) root.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  // ---- starting and leaving ----
  function startLocal(n: number) {
    sound.stop();
    shotNote = '';
    display.lastShot('');
    snaps.clear(); localClock = undefined; roomState = null; playedActions = 0;
    const order = Array.from({ length: Math.max(2, Math.min(4, n || 2)) }, (_, i) => String(i + 1).padStart(12, '0'));
    const names: Record<string, string> = {};
    order.forEach((id, i) => { names[id] = `Player ${i + 1}`; snaps.set(id, { cs: names[id], joined: i, turns: {}, shops: {} }); });
    host = { seed: crypto.getRandomValues(new Uint32Array(1))[0], rounds: roundsFor(order.length), order, names };
    mine = order;
    mode = 'local';
    match = Room.matchFor(host, '501');
    banner = null; shopPick = {}; paused = false; lastTurnKey = '';
    say('New game. Each player shops first, then round 1 starts.');
    bringIntoView();
    step();
  }

  let joining = false;
  /** Bumped whenever a join in progress is abandoned (Back, leaving the room), so it stops. */
  let joinAttempt = 0;
  /** The attempt that is reopening a saved seat on its own after a reload, while it runs. */
  let resumeAttempt = 0;
  /** A room whose saved seat this tab must not take: it was told the seat is open in another tab
   * and promised a new player. */
  let freshSeatRoom: string | null = null;
  /** Gives up this tab's claim on its seat in the room it is in (see claimSeat). */
  let releaseSeat: (() => void) | null = null;
  const seatLocks = () => (typeof navigator !== 'undefined' ? navigator.locks : undefined);
  /** `resume` is set when the page opens itself back into a room it has a saved seat for. */
  async function startOnline(code: string, creator: boolean, resume = false) {
    // One room at a time: a double tap on Join must not open two connections.
    if (joining || link) return;
    joining = true;
    const attempt = ++joinAttempt;
    resumeAttempt = resume ? attempt : 0;
    const done = () => { if (attempt === joinAttempt) joining = false; };
    const abandoned = () => attempt !== joinAttempt || mode !== 'menu' || !!link;
    const { RoomLink } = await import('./authority-net').catch(() => ({ RoomLink: null })).finally(done);
    if (abandoned()) return; // went back, left, or already joined while the code loaded
    if (!RoomLink) { menuNote = 'Online play could not load. Try playing on this computer.'; return renderOverlay(); }
    // The seat (player id and ticket) this tab held in this room before a reload, so a player in
    // a match keeps playing instead of coming back as a watcher. Only one tab may use a seat: a
    // tab opened from this one carries a copy of it, and two players under one id would clash.
    let store: Storage | undefined;
    try { store = sessionStorage; } catch { /* storage blocked: no seat to keep */ }
    let saved = creator || freshSeatRoom === code ? null : loadSeat(store, code, true);
    if (saved && !/^[0-9a-f]{48}$/.test(saved.ticket)) saved = null; // old relay seat
    releaseSeat?.(); releaseSeat = null;
    if (saved) {
      joining = true;
      const claim = await claimSeat(seatLocks(), code, saved.player, true).finally(done);
      const release = typeof claim === 'function' ? claim : null;
      if (abandoned()) { release?.(); return; }
      if (release) releaseSeat = release;
      else {
        saved = null;
        if (resume) {
          // Join from here comes in as a new player, as this note says, even once the other tab closes.
          freshSeatRoom = code;
          menuNote = claim === 'unavailable'
            ? 'This browser can’t check whether the room is open in another tab. Press Join to come in as a new player.'
            : 'This room is already open in another tab. Press Join to come in as a new player.';
          return renderOverlay();
        }
      }
    } else if (resume) return;
    const newTicket = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('');
    // A ticket saved before a reload is used again only by the tab that holds it: a copied tab
    // carries the same session storage, and two tabs sending one ticket would share a seat.
    let ticket = saved?.ticket ?? lobbyTickets.get(code) ?? null;
    if (!ticket) {
      const pending = pendingTicket(store, code);
      if (pending) {
        const held = await holdTicket(pending);
        if (abandoned()) { held?.(); return; } // went back or left while waiting for the lock
        if (held) { releaseTicket?.(); releaseTicket = held; heldTicketId = pending; ticket = pending; }
      }
    }
    ticket ??= newTicket();
    // Hold every ticket before it is saved below, so a tab copied mid-request can't take it over.
    if (ticket !== saved?.ticket && !heldTicket(ticket)) {
      const held = await holdTicket(ticket);
      if (abandoned()) { held?.(); return; }
      if (held) { releaseTicket?.(); releaseTicket = held; heldTicketId = ticket; }
      else ticket = newTicket(); // another tab holds it: come in as a new player
    }
    snaps.clear(); localClock = undefined; roomState = null; playedActions = 0;
    host = null; match = null; banner = null; shopPick = {}; paused = false; lastTurnKey = '';
    const invite = new URL(location.href);
    if (new URLSearchParams(invite.hash.slice(1)).has('key') || invite.searchParams.get('private') === '1') {
      invite.searchParams.delete('mode');
      location.replace(invite);
      return;
    }
    excludedPlayers.clear();
    lobbyNotice = '';
    mode = 'online';
    history.replaceState(null, '', `#room=${code}`);
    const thisLink: RoomLink = link = new RoomLink(code, {
      status(s: LinkStatus, detail?: string) {
        if (link !== thisLink) return;
        netDetail = detail ?? '';
        net.textContent = s === 'live' ? `Room ${code}, you are ${thisLink.callsign}` : s === 'connecting' ? (detail || 'Connecting…') : 'Offline';
        render();
      },
      state(state, notice) {
        if (link !== thisLink) return;
        if (notice) lobbyNotice = notice;
        followRoom(state);
      },
    }, '501');
    bringIntoView();
    lobbyTickets.set(code, ticket);
    // The room may take this ticket before the reply arrives: keep it so a reload asks again with it.
    try { store?.setItem(PENDING + code, `${creator ? 'create' : 'join'}:${ticket}`); } catch { /* storage blocked */ }
    const state = await thisLink.start(creator, ticket);
    if (!state || link !== thisLink) {
      // The room is gone or full: nothing to ask again after a reload.
      if (link === thisLink && /closed or does not exist|full/.test(netDetail)) clearPending(store, code);
      return;
    }
    me = thisLink.player;
    mine = [me];
    const kept = saved?.player === me ? saved : null;
    if (!kept) {
      // A new seat: claim it, so a tab opened from this one starts its own instead of sharing it.
      releaseSeat?.(); releaseSeat = null;
      void claimSeat(seatLocks(), code, me, true).then(claim => {
        const release = typeof claim === 'function' ? claim : null;
        if (link === thisLink) releaseSeat = release; else release?.();
      });
    }
    if (freshSeatRoom === code) freshSeatRoom = null;
    const joined = kept?.joined ?? Date.now();
    if (store) {
      // Keep the request until the seat is safely saved: a reload asks again with its ticket.
      if (saveSeat(store, code, { player: me, ticket: thisLink.ticket, creator: state.creator === me, joined }, true)) clearPending(store, code);
      try { store.setItem('rockoon-501-worker-room', code); } catch { /* storage blocked */ }
    }
    followRoom(state, true);
  }

  function followRoom(state: RoomState, initial = false) {
    roomState = state;
    if (!host && state.host) {
      host = state.host;
      match = Room.matchFor(host);
      // Reloads and spectators start at the last settled point without reanimating history.
      if (initial) {
        for (const action of state.actions) Room.apply(match, action);
        playedActions = state.actions.length;
      }
      say(host.order.includes(me) ? 'The game has started.' : 'The game has started. You are watching.');
      if (initial && match.phase === 'over') showRoundResult();
    }
    step();
  }

  function hostStart() {
    if (roomState?.creator !== me) return;
    lobbyNotice = '';
    link?.send({ kind: 'start', players: selectedPlayers() });
    render();
  }

  function quit(nextMenu: 'home' | 'local' = 'home') {
    const link0 = link?.room ?? '';
    sound.stop();
    shotNote = '';
    display.lastShot('');
    link?.stop(); link = null;
    joinAttempt++; joining = false;
    releaseSeat?.(); releaseSeat = null;
    try { sessionStorage.removeItem('rockoon-501-worker-room'); } catch { /* storage blocked */ }
    if (link0) { let store: Storage | undefined; try { store = sessionStorage; } catch { /* blocked */ } clearPending(store, link0); }
    joinedByCode = false;
    mode = 'menu'; menuStep = nextMenu; host = null; match = null; anim = null; ascent = null; remoteRise = null; banner = null; paused = false; drag = null;
    snaps.clear(); localClock = undefined; roomState = null; playedActions = 0; mine = []; me = ''; lastTurnKey = '';
    net.textContent = '';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    render();
  }

  // The seat survives a reload, including a return from the back/forward cache.
  let parked = false;
  addEventListener('pagehide', e => {
    if (!link) return;
    link.stop(); link = null;
    // Kept in the back/forward cache: coming back reloads, which resumes the seat.
    parked = e.persisted;
  });
  addEventListener('pageshow', e => { if (e.persisted && parked) location.reload(); });

  // ---- controls ----
  function adjust(kind: 'angle' | 'power' | 'weapon', delta: number) {
    if (!match || !canAct()) return;
    const u = shooter(), p = match.players[match.turn];
    if (kind === 'angle') u.angle = Math.max(0, Math.min(180, u.angle + delta));
    if (kind === 'power') u.power = Math.max(0, Math.min(100, u.power + delta));
    if (kind === 'weapon') {
      const owned = G.WEAPONS.filter(w => p.ammo[w.id as keyof typeof p.ammo] > 0).map(w => w.id);
      const k = owned.indexOf(u.weapon);
      u.weapon = owned[(k + delta + owned.length) % owned.length] ?? 'baby';
      say(G.WEAPON[u.weapon].name);
    }
    renderHud();
  }

  // Drag to aim: press anywhere on the playfield on your turn, and point where you want to shoot.
  let dragId = -1;
  const aimAt = (e: PointerEvent) => {
    const w = view.toWorld(e.clientX, e.clientY);
    const u = shooter();
    const { angle, power } = G.aimFromPoint(u, w.x, w.y, match!.field!.wind);
    u.angle = angle; u.power = power;
    drag = { x: w.x, y: w.y };
    renderHud();
  };
  canvas.addEventListener('pointerdown', e => {
    if (!canAct() || e.button !== 0 || dragId !== -1) return;
    e.preventDefault();
    dragId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    aimAt(e);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === dragId && canAct()) aimAt(e); });
  const endDrag = (e: PointerEvent) => {
    if (e.pointerId !== dragId) return;
    dragId = -1; drag = null;
    if (canAct()) say(`Aim ${shooter().angle} degrees, power ${shooter().power}.`);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  // The buttons: hold to keep turning.
  const parseAdj = (b: HTMLElement) => { const [k, d] = (b.dataset.adj ?? '').split(':'); return [k as 'angle' | 'power' | 'weapon', Number(d)] as const; };
  let hold: ReturnType<typeof setTimeout> | undefined;
  let holdPointer: number | undefined;
  const stopHold = () => { clearTimeout(hold); hold = undefined; holdPointer = undefined; };
  hud.controls.addEventListener('pointerdown', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-adj]');
    if (!btn || btn.disabled || e.button !== 0 || !e.isPrimary || holdPointer !== undefined) return;
    const [kind, d] = parseAdj(btn);
    adjust(kind, d);
    if (kind === 'weapon') return;
    let n = 0;
    const again = () => {
      if (!canAct()) return stopHold();
      adjust(kind, d * (n++ > 12 ? 2 : 1));
      hold = setTimeout(again, 60);
    };
    btn.setPointerCapture(e.pointerId);
    holdPointer = e.pointerId;
    hold = setTimeout(again, 350);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    hud.controls.addEventListener(event, e => { if (e.pointerId === holdPointer) stopHold(); });
  }
  window.addEventListener('blur', stopHold);
  hud.controls.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!btn) return;
    if (btn.dataset.fire !== undefined) return fireNow();
    // A tap or mouse click was already handled on pointerdown; this is the keyboard.
    if (e.detail > 0) return;
    const [kind, d] = parseAdj(btn);
    if (kind) adjust(kind, d);
  });

  // Keys pressed inside the game, and also those pressed elsewhere on the page while a match
  // is on screen: Safari and Firefox on macOS do not focus a button when it is clicked, and a
  // first visit has focus on the page, not the canvas. Keys meant for a link, button or field
  // outside the game are left alone, and so is Space when the game is scrolled out of view.
  root.addEventListener('keydown', onKey);
  const onScreen = () => { const r = root.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement | null;
    if (mode === 'menu' || !match || (t && root.contains(t))) return;
    if (t && t !== document.body && t.closest('a, button, input, select, textarea, summary, [contenteditable], [tabindex], [role="button"]')) return;
    if (!onScreen()) return;
    onKey(e);
  });
  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (howto) {
      if (e.key === 'Escape' && !e.repeat && !document.fullscreenElement) { e.preventDefault(); closeHowto(); }
      return;
    }
    if (mode === 'menu') return;
    // Holding Enter on Launch must not also trigger Release.
    if (e.repeat && e.key === 'Enter' && t.closest('[data-fire]')) { e.preventDefault(); return; }
    const big = e.shiftKey ? 5 : 1;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft': adjust('angle', big); break;
      case 'ArrowRight': adjust('angle', -big); break;
      case 'ArrowUp': adjust('power', big); break;
      case 'ArrowDown': adjust('power', -big); break;
      case 'q': case 'Q': adjust('weapon', -1); break;
      case 'e': case 'E': adjust('weapon', 1); break;
      case ' ': case 'Enter':
        // A focused button or link gets its own Space and Enter; anywhere else launches.
        if (e.repeat || t.closest('button, a, summary, [role="button"]')) { handled = false; break; }
        fireNow(); break;
      case 'p': case 'P': case 'Escape': if (e.repeat || document.fullscreenElement && e.key === 'Escape') { handled = false; break; } togglePause(); break;
      case 'm': case 'M': if (e.isTrusted && !e.repeat) sound.toggle(); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  window.addEventListener('hashchange', () => {
    const invite = new URL(location.href);
    const fragment = new URLSearchParams(invite.hash.slice(1));
    if (fragment.has('key')) {
      invite.searchParams.delete('mode');
      location.replace(invite);
    } else if (!link && (mode === 'menu' || mode === 'local')) {
      const code = fragment.get('room')?.toUpperCase() ?? '';
      if (!Room.ROOM_CODE.test(code)) return;
      // As in the regular game, an invite opened in this tab leaves a local game for the join screen.
      if (mode === 'local') {
        shotNote = '';
        display.lastShot('');
        mode = 'menu'; host = null; match = null; anim = null; ascent = null; remoteRise = null; banner = null; paused = false; drag = null;
        snaps.clear(); localClock = undefined; mine = []; lastTurnKey = '';
      }
      joinCode = code;
      menuStep = 'join';
      render();
    }
  });

  render();
  // Sent here by the regular game: Make a room (#new), or Join with a room code (#join=CODE).
  const sentToJoin = new URLSearchParams(location.hash.slice(1)).get('join')?.toUpperCase() ?? '';
  if (location.hash === '#new' || Room.ROOM_CODE.test(sentToJoin)) {
    // #join=CODE becomes #room=CODE at once, so a reload before the seat arrives offers that room's
    // join screen. #new stays until startOnline names the room, so a reload makes a room again.
    if (sentToJoin) history.replaceState(null, '', `${location.pathname}${location.search}#room=${sentToJoin}`);
    joinCode = sentToJoin;
    joinedByCode = !!sentToJoin;
    menuStep = sentToJoin ? 'join' : 'online';
    void startOnline(sentToJoin || newServerRoomCode(), !sentToJoin);
  } else
  // Reloaded into a room this tab has a seat in: go straight back in, without pressing Join.
  {
    const code = joinCode.toUpperCase();
    let saved = null;
    try { saved = Room.ROOM_CODE.test(code) ? loadSeat(sessionStorage, code, true) : null; } catch { /* storage blocked */ }
    let pending = null;
    try { pending = Room.ROOM_CODE.test(code) ? pendingRequest(sessionStorage, code) : null; } catch { /* storage blocked */ }
    if (saved) void startOnline(code, false, true);
    // Reloaded before the room answered: ask again with the same ticket.
    else if (pending) { menuStep = pending.create ? 'online' : 'join'; joinedByCode = !pending.create; void startOnline(code, pending.create); }
    else if (Room.ROOM_CODE.test(code)) { menuStep = 'join'; render(); }
  }
}
