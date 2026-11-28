import { validInviteKey } from '../room-crypto';
import { inviteKey, setupInvite } from '../room-invite';
// Rockoon Battle: the page's game. Rules live in logic.mjs, online rooms in room.mjs and net.ts,
// and the canvas drawing in render.ts. Hot-seat and online play share one path: every move is
// written into a player's snapshot and room.mjs decides what happens next, so both modes run
// the very same rules.
import * as G from './logic.mjs';
import { STEPS } from './steps.mjs';
import { icon } from '../icons.mjs';
import { patch } from '../patches.mjs';
import * as Room from './room.mjs';
import { claimSeat, loadSeat, saveSeat } from './seat.mjs';
import { Renderer, rocketSvg, type Scene } from './render';
import type { RoomLink, LinkStatus, Snapshot } from './net';

type Snap = { clock?: { turn: number; until: number }; forecast?: { turn: number; high: boolean }; p?: number; catchUp?: boolean; cs: string; joined: number; creator?: boolean; turns: Record<number, { angle: number; power: number; weapon: string }>; shops: Record<number, string[]>; host?: Host; rising?: number; log?: Record<number, { angle: number; power: number; weapon: string } | 'skip'>; shopLog?: Record<number, string[][]>; standin?: Record<string, string> };
type Host = { seed: number; rounds: number; order: string[]; names: Record<string, string> };
type Match = ReturnType<typeof G.createMatch>;
type Field = NonNullable<Match['field']>;

/** At least three rounds, and one per crew, so every crew launches once from every slot. */
const roundsFor = (crews: number) => Math.max(3, crews);
const HOWTO_KEY = 'rockoon-battle:how-to-seen';
const FLIGHT_SPEED = 1.6; // path points are 1/60 s of game time; play a little faster than real
const LIFT_TIME = 1.1;
const TURN_MS = 15_000;
const PUBLIC_ROOM = 'PUBLC';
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
    round: $('[data-round]'), board: $('[data-board]'), controls: $('[data-controls]'), wait: $('[data-wait]'), now: $('[data-now]'),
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
  const seen = new Map<string, number>();
  let mine: string[] = []; // the player ids this screen controls
  let link: RoomLink | null = null;
  let me = '';
  let paused = false;
  let howto = !seenHowto();
  /** This screen's balloon on the way up, then waiting at the release point (`held` seconds). */
  let ascent: { turn: number; elapsed: number; meterMs: number } | null = null;
  /** Another crew's balloon seen rising (from their `rising` flag): which turn, and since when. */
  let remoteRise: { key: string; since: number } | null = null;
  let anim: null | { phase: 'lift' | 'flight' | 'boom' | 'settle' | 'rest'; t: number; pos: number; path: number[][]; flightSamples: number; before: Field; after: Field; blast: ReturnType<typeof G.fire>['blast']; weapon: string; hit: ReturnType<typeof G.fire>['hit']; scored: boolean; shooter: number } = null;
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
  if (!joinCode) { try { joinCode = sessionStorage.getItem('rockoon-room') ?? ''; } catch { /* storage blocked */ } }
  if (joinCode) menuStep = 'join';
  let lastTurnKey = '';
  let liveSince = 0; // when this screen's room connection last went live
  let adoptedAt = 0; // when this screen picked up the match settings
  let catchUpUntil = 0; // until then this screen is catching up (see roomView)
  let notLiveSince: number | null = null, firstLive = true, rejoiningRoom = false;
  let rejoinedSession = false; // this connection began after a reload or time offline
  const metSinceLive = new Set<string>(); // players heard from since this screen went live
  let shotNote = ''; // what the last shot did, shown with the next turn

  function seenHowto() { try { return localStorage.getItem(HOWTO_KEY) === '1'; } catch { return false; } }
  function closeHowto() { howto = false; try { localStorage.setItem(HOWTO_KEY, '1'); } catch { /* private mode */ } render(); }
  helpBtn.addEventListener('click', () => { howto = true; render(); });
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
  });

  // ---- sound (off until asked for) ----
  let audio: AudioContext | null = null;
  let sound = false;
  function beep(kind: 'fire' | 'boom' | 'turn') {
    if (!sound) return;
    audio ??= new AudioContext();
    const t = audio.currentTime, gain = audio.createGain();
    gain.connect(audio.destination);
    if (kind === 'boom') {
      // A short burst of filtered noise sounds much more like a bang than a tone.
      const len = Math.floor(audio.sampleRate * 0.5), buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = audio.createBufferSource(), lp = audio.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(120, t + 0.5);
      src.buffer = buf; src.connect(lp).connect(gain); gain.gain.setValueAtTime(0.5, t); src.start(t);
      return;
    }
    const osc = audio.createOscillator();
    osc.type = kind === 'fire' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(kind === 'fire' ? 420 : 660, t);
    osc.frequency.exponentialRampToValueAtTime(kind === 'fire' ? 160 : 880, t + 0.2);
    gain.gain.setValueAtTime(0.08, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain); osc.start(t); osc.stop(t + 0.3);
  }
  soundBtn.addEventListener('click', () => toggleSound());
  function toggleSound() {
    sound = !sound;
    soundBtn.setAttribute('aria-pressed', String(sound));
    soundBtn.setAttribute('aria-label', sound ? 'Sound on' : 'Sound off');
    soundBtn.innerHTML = icon(sound ? 'sound-on' : 'sound-off');
    if (sound) void (audio ??= new AudioContext()).resume();
  }
  pauseBtn.addEventListener('click', () => togglePause());
  function togglePause() {
    // Online, the match runs on everyone's screens, so one player cannot pause it.
    if (mode === 'menu' || (mode === 'online' && !paused)) return;
    paused = !paused;
    pauseBtn.innerHTML = icon(paused ? 'play' : 'pause');
    pauseBtn.setAttribute('aria-pressed', String(paused));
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
  function publish() {
    if (mode === 'online' && link) { link.publish(snapOf(me)); keepSeat?.(); }
  }
  const waitingOn = (): ReturnType<typeof Room.nextAction> | null => (match && host ? Room.nextAction(match, host, snaps, roomView()) : null);
  const myTurn = () => {
    const a = waitingOn();
    return !!a && a.kind === 'wait' && !a.sent && match!.phase === 'play' && mine.includes(a.ids[0]);
  };
  const shooter = () => match!.field!.units[match!.turn];

  /** Runs every action that is ready. Shots animate one at a time. */
  /** Whether this screen is catching up: just (re)joined, just picked up a running match, or just
   * met a player with history it missed. Its snapshot says so, for the other screens. */
  const catchingUp = () => mode === 'online' && Date.now() < catchUpUntil;

  /** Keeps this screen's catchUp flag in step with catchingUp(), publishing only on a change. */
  function syncCatchUpFlag() {
    if (mode === 'online' && snaps.has(me) && !!snapOf(me).catchUp !== catchingUp()) {
      if (catchingUp()) snapOf(me).catchUp = true; else delete snapOf(me).catchUp;
      publish();
    }
  }

  /** Records the next turn if this screen is the committer, and keeps a copy of the history. */
  const timeDisplay = $('[data-turn-clock]');
  const turnNow = () => Date.now() + (mode === 'online' ? link?.clockOffset ?? 0 : 0);
  const meter = $('[data-accuracy]');
  const marker = $('[data-accuracy-marker]');
  const meterPosition = () => 1 - 4 * Math.abs(((ascent?.meterMs ?? 0) % METER_CYCLE_MS) / METER_CYCLE_MS - 0.5);
  function turnClock() {
    if (!match || !host || match.phase !== 'play') return;
    const clock = snaps.get(Room.committerFor(host, goneIds()))?.clock;
    return clock?.turn === match.log.length ? clock : undefined;
  }
  function record() {
    if (!match || !host) return;
    syncCatchUpFlag();
    const gone = goneIds();
    const committer = Room.committerFor(host, gone);
    let changed = mine.includes(committer) && Room.commit(match, host, snaps, gone, committer, (turnClock()?.until ?? Infinity) <= turnNow());
    if (mode === 'online' && host.order.includes(me) && Room.mirror(match, host, snaps, me)) changed = true;
    if (changed) publish();
  }

  function step() {
    if (!match || !host) return render();
    // Two copies of the history disagreed and the earlier player's won: start again from it.
    if (mode === 'online' && Room.diverged(match, host, snaps, roomView())) {
      anim = null; banner = null; ghosts = { round: -1, paths: {} };
      clearAscent();
      match = Room.replay(host, snaps, roomView()).match;
      // A request made for a turn in the old timeline must not fire in the new one.
      for (const id of mine) {
        const turns = snapOf(id).turns;
        for (const k of Object.keys(turns)) if (Number(k) >= match.log.length) delete turns[Number(k)];
      }
      publish();
      say('Caught up with the room.');
    }
    syncCatchUpFlag(); // also while paused or animating, so the flag never sticks on
    if (anim || paused) return render();
    // A round's result stays up until it's dismissed, but the committer keeps recording turns
    // for everyone else while it's showing.
    if (banner) {
      record();
      return render();
    }
    for (let guard = 0; guard < 50; guard++) {
      // The committer records each turn once; everyone, the committer included, then plays that record.
      record();
      const action = Room.nextAction(match, host, snaps, roomView());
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
        anim = { phase: staged ? 'flight' : 'lift', t: 0, pos: 0, path: result.path, flightSamples: result.flightSamples, before, after: match.field!, blast: result.blast, weapon: result.weapon, hit: result.hit, scored: false, shooter: shooterIndex };
        drag = null;
        if (staged) beep('fire');
        return render();
      }
      if (action.kind === 'shop' || action.kind === 'skip') {
        clearAscent();
        remoteRise = null;
        Room.apply(match, action); shopPick = {};
        if (action.kind === 'skip' && match.phase !== 'play') { shotNote = 'Turn skipped.'; showRoundResult(); break; }
        continue;
      }
      break;
    }
    render();
  }

  /** Players this screen gives up on after 30 seconds without a snapshot. Their turns are
   * skipped, and if the committer is one of them the next player in the order takes over. */
  /** How this screen sees the room, for room.mjs: who has gone, who it is, and whether it has
   * just (re)joined, or just picked up a match already under way: then it accepts the turns its
   * stand-in recorded without it. */
  function roomView() {
    return { gone: goneIds(), me, rejoined: catchingUp() };
  }

  function goneIds() {
    if (mode !== 'online' || !host) return [];
    const now = Date.now();
    // Just (re)connected: give everyone time to be heard again before deciding anyone left.
    if (now - liveSince < 10_000) return [];
    return host.order.filter(id => id !== me && now - (seen.get(id) ?? 0) > 30_000);
  }

  const canAct = () => (turnClock()?.until ?? Infinity) > turnNow() && myTurn() && !anim && !paused && !banner && !howto;

  /** Ends this screen's balloon climb, and takes its "rising" flag back down. */
  function clearAscent() {
    if (!ascent) return;
    ascent = null;
    for (const id of mine) if (snapOf(id).rising !== undefined) { delete snapOf(id).rising; publish(); }
  }

  function fireNow() {
    if (!match || !canAct()) return;
    const id = host!.order[match.turn];
    if (!ascent) {
      ascent = { turn: match.log.length, elapsed: 0, meterMs: 0 };
      // Let the other screens show this balloon rising too (display only).
      snapOf(id).rising = match.log.length;
      publish();
      say('Balloon rising.', true);
      renderHud();
      return;
    }
    if (ascent.elapsed < LIFT_TIME) return;
    const u = shooter();
    u.weapon = G.readyWeapon(match, match.turn);
    const position = meterPosition();
    const offset = Math.abs(position) <= 0.16 ? 0 : Math.round(position * 12);
    const angle = Math.max(0, Math.min(180, u.angle + offset));
    say(offset === 0 ? 'Centered release.' : `Release drifted by ${Math.abs(offset)} degrees.`, true);
    snapOf(id).turns[match.log.length] = { angle, power: u.power, weapon: u.weapon };
    delete snapOf(id).rising;
    publish();
    step();
  }

  // ---- the animation loop: always running, so the sky, clouds and effects move smoothly ----
  let last = performance.now();
  function frame(now: number) {
    requestAnimationFrame(frame);
    const frameMs = now - last;
    const dt = Math.min(0.05, frameMs / 1000);
    last = now;
    if (anim && !paused) advance(dt);
    if (ascent && !paused && ascent.elapsed < LIFT_TIME) {
      ascent.elapsed = Math.min(LIFT_TIME, ascent.elapsed + dt);
      if (ascent.elapsed === LIFT_TIME) {
        say('Balloon ready. Release rocket.', true);
        renderHud();
      }
    } else if (ascent && canAct()) {
      ascent.meterMs += frameMs;
    }
    meter.hidden = !ascent || ascent.elapsed < LIFT_TIME || !canAct();
    if (!meter.hidden) marker.style.left = `${50 + 50 * meterPosition()}%`;
    if (host && match?.phase === 'play' && !anim) {
      const committer = Room.committerFor(host, goneIds());
      if (!turnClock() && !banner && !howto && mine.includes(committer)) {
        snapOf(committer).clock = { turn: match.log.length, until: turnNow() + TURN_MS };
        publish();
      }
      const clock = turnClock();
      if (clock && paused && mode === 'local') clock.until += frameMs;
      const remaining = Math.max(0, Math.ceil(((clock?.until ?? turnNow() + TURN_MS) - turnNow()) / 1000));
      if (timeDisplay.textContent !== `${remaining} s`) timeDisplay.textContent = `${remaining} s`;
      timeDisplay.hidden = !clock;
      if (clock && remaining === 0 && mine.includes(committer) && !paused && !banner) {
        say('Time expired. Turn passed to the next crew.', true);
        step();
      }
    } else timeDisplay.hidden = true;
    view.draw(scene(), paused ? 0 : dt, sceneSeed());
  }
  requestAnimationFrame(frame);

  const sceneSeed = () => (match ? (match.seed + match.round) >>> 0 : 7);

  function advance(dt: number) {
    const a = anim!;
    a.t += dt;
    if (a.phase === 'lift') {
      if (a.t >= LIFT_TIME) { a.phase = 'flight'; a.t = 0; beep('fire'); renderHud(); }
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
        if (a.blast) { view.boom(a.blast.x, a.blast.y, a.blast.r, !a.blast.air); beep('boom'); }
        if (!a.scored) hitFeedback(a);
      }
    } else if (a.phase === 'boom' && a.t >= (a.blast ? BOOM_TIME : 0.2)) { a.phase = 'settle'; a.t = 0; }
    else if (a.phase === 'settle' && a.t >= SETTLE_TIME) { a.phase = 'rest'; a.t = 0; }
    else if (a.phase === 'rest' && a.t >= 0.35) finishShot();
  }

  function hitFeedback(a: NonNullable<typeof anim>) {
    const { hit } = a;
    const frame = hit.points ? hit.at : a.pos;
    const { x, y } = G.targetPosition(a.before, frame / G.FLIGHT_SAMPLES_PER_SECOND);
    view.float(x, y + 22, hit.points ? `${hit.label} +${hit.points}` : 'Miss', hit.bullseye ? '#fff4af' : '#ffdd87');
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
      return { ...before, target: G.targetPosition(before, Math.min(anim.pos, anim.flightSamples) / G.FLIGHT_SAMPLES_PER_SECOND), terrain: reshaped ? after.terrain : before.terrain, pads, units, colors, names, released: away ? shooter : undefined, active: -1, preview: null, drag: null,
        shot: phase === 'flight' ? { path: anim.path, pos: anim.pos } : null };
    }
    const act = canAct() && match.phase === 'play';
    const pads = match.field.units;
    // This screen's balloon climbing, or another crew's balloon they have told us is rising.
    let progress = ascent ? ascent.elapsed / LIFT_TIME : 0;
    if (!ascent && match.phase === 'play' && host) {
      const owner = host.order[match.turn];
      const key = `${match.round}:${match.log.length}`;
      if (!mine.includes(owner) && snaps.get(owner)?.rising === match.log.length) {
        if (remoteRise?.key !== key) remoteRise = { key, since: performance.now() };
        progress = Math.min(1, (performance.now() - remoteRise.since) / (LIFT_TIME * 1000));
      } else if (remoteRise?.key === key) remoteRise = null;
    }
    const units = progress > 0 ? pads.map((u, i) => i === match!.turn
      ? { ...u, ...G.balloonPosition(u, match!.field!.wind, progress) } : u) : pads;
    return {
      target: G.targetPosition(match.field), terrain: match.field.terrain, pads, units, wind: match.field.wind, colors, names,
      active: match.phase === 'play' ? match.turn : -1,
      preview: act ? G.aimPreview(match, 40) : null,
      targetPreview: act ? Array.from({ length: 9 }, (_, i) => G.targetPosition(match!.field!, i / 4)) : undefined, drag: act ? drag : null, shot: null,
      ghost: act && ghosts.round === match.round ? ghosts.paths[match.turn] ?? null : null,
    };
  }
  function finishShot() {
    const { blast, weapon, hit } = anim!;
    const score = hit.bullseye ? `Bullseye award! +${hit.points} points.`
      : hit.points ? `${hit.label}! +${hit.points} point${hit.points === 1 ? '' : 's'}.` : 'Missed the target.';
    const impact = blast?.air ? 'Rocket burst at the target.' : blast?.cutDepth
      ? `${G.WEAPON[weapon].name} impact: ${G.WEAPON[weapon].impact.name.toLowerCase()}.`
      : blast ? 'Hit bedrock.' : '';
    const moved = blast?.moved.map(({ crew }) => match!.players[crew].name) ?? [];
    const pads = moved.length === 1 ? `${moved[0]}'s launch pad moved.`
      : moved.length ? `Launch pads moved for ${moved.join(', ')}.` : '';
    shotNote = [score, impact, pads].filter(Boolean).join(' ');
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
    pauseBtn.title = mode === 'online' ? 'An online match cannot be paused' : 'Pause';
    renderHud();
    renderOverlay();
    turnToast();
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-forecast]')) {
    button.addEventListener('click', () => {
      if (!match || match.phase !== 'play') return;
      const id = mode === 'online' ? me : mine[match.turn];
      if (!snaps.has(id)) return;
      snapOf(id).forecast = { turn: match.log.length, high: button.dataset.forecast === 'high' };
      publish();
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
    hud.round.textContent = match ? `Round ${Math.max(1, match.round)}/${match.rounds}` : '';
    const board = match ? match.players.map((pl, i) => {
      const cls = i === turn && !anim ? 'now' : '';
      return `<li${cls ? ` class="${cls}"` : ''} style="--c:${pl.color}"><b>${esc(pl.name)}</b><span class="cr" title="Credits">${icon('credit', 15)}<span class="sr-only">Credits</span> ${pl.credits}</span><span class="pt" title="Points">${icon('star', 15)}<span class="sr-only">Points</span> ${pl.score}</span></li>`;
    }).join('') : '';
    if (hud.board.dataset.html !== board) { hud.board.innerHTML = board; hud.board.dataset.html = board; }
    const act = canAct();
    for (const b of hud.controls.querySelectorAll('button')) (b as HTMLButtonElement).disabled = !act;
    root.dataset.playing = String(playing || !!anim);
    const rising = !!ascent && ascent.elapsed < LIFT_TIME;
    const label = rising ? 'Balloon rising…' : ascent ? 'Release rocket' : 'Launch balloon';
    if (hud.launch.textContent !== label) hud.launch.textContent = label;
    hud.launch.setAttribute('aria-disabled', String(!act || rising));
    // When it is not this screen's turn, the controls make way for a short note.
    let wait = '';
    if (anim || (playing && !act)) {
      const a = waitingOn();
      if (anim) wait = anim.phase === 'lift' ? 'Balloon rising…' : 'Rocket released';
      else if (paused) wait = 'Paused';
      else if (a?.kind === 'wait' && a.sent) wait = 'Sending the shot…';
      else if (a?.kind === 'wait' && !mine.includes(a.ids[0])) wait = snaps.get(a.ids[0])?.rising === match!.log.length ? `${p!.name}'s balloon is up…` : `Waiting for ${p!.name}…`;
    }
    hud.controls.dataset.wait = wait ? 'true' : 'false';
    hud.wait.textContent = wait;
    // The "what to do now" line: one instruction, and a link to that step on the page.
    const step = (id: string, text: string) => {
      const i = STEPS.findIndex(s => s.id === id);
      return `<span class="now-n">Step ${i + 1} of ${STEPS.length}</span> ${esc(text)} <a href="#step-${id}">How?</a>`;
    };
    const now = playing && act && p ? (rising ? 'Balloon rising…' : ascent
      ? step('launch', 'Balloon ready. Release when the marker crosses the center.')
      : step('aim', `${p.name}: aim at the gold ring, then press Launch balloon.`))
      : playing && wait ? esc(wait)
      : match?.phase === 'shop' && !banner && !howto ? step('shop', 'Each crew chooses rockets, then presses Done.')
      : '';
    if (hud.now.dataset.html !== now) { hud.now.innerHTML = now; hud.now.dataset.html = now; }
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
    if (mineNow) beep('turn');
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
    else if (banner) { kind = 'banner'; html = `<h3>${esc(banner.title)}</h3><p>${esc(banner.text)}</p>${scoresHtml()}<div class="row"><button type="button" class="go big" data-act="banner">${match?.phase === 'over' ? 'Back to the start' : 'Next'}</button></div>`; }
    else if (match && !anim && match.phase === 'shop') { kind = 'shop'; html = shopHtml(); }
    const changedPanel = overlay.dataset.kind !== kind;
    const focusWasInside = overlay.contains(document.activeElement);
    overlay.hidden = !html;
    overlay.dataset.kind = kind;
    canvas.inert = !!html;
    if (overlay.dataset.html !== html) {
      const focused = focusWasInside ? (document.activeElement as HTMLElement).dataset.act : null;
      overlay.innerHTML = html ? `<div class="panel">${html}</div>` : '';
      overlay.dataset.html = html;
      if (html && (focusWasInside || (changedPanel && root.contains(document.activeElement)))) {
        const target = (focused && overlay.querySelector<HTMLElement>(`[data-act="${focused}"]:not(:disabled)`)) || overlay.querySelector<HTMLElement>('input, .go:not(:disabled), button:not(:disabled)');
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
      <p class="small"><a href="#steps">See all ${STEPS.length} steps</a>, each with its own link to share.</p>
      <div class="row"><button type="button" class="go big" data-act="howto">Got it!</button></div>`;
  }

  function menuHtml() {
    if (menuStep === 'local') return `<h3>How many players?</h3><p>Take turns on this computer.</p>
      <div class="row">${[2, 3, 4].map(n => `<button type="button" class="go big num" data-act="local" data-n="${n}">${n}</button>`).join('')}</div>
      <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    if (menuStep === 'online') return `<h3>Play online</h3><p>Each player uses their own computer or tablet.</p>
      <div class="row"><button type="button" class="go big" data-act="public">Public lobby</button><button type="button" class="go big" data-act="create">✨ Make a room</button><button type="button" class="go big" data-act="to-join">🔑 Join a room</button></div>
      <p class="small">${esc(menuNote)}</p>
      <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    if (menuStep === 'join') {
      return `<h3>Join a room</h3><p>Open the invite link or scan the QR code your friend shares, then press Join.</p>
        <div class="row"><input data-code class="code-in" aria-label="Room code" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABC12" value="${esc(joinCode)}" /></div>
        <div class="row"><button type="button" class="go big" data-act="join">Join</button></div>
        <p class="small" role="alert">${esc(menuNote)}</p>
        <div class="row"><button type="button" data-act="back">◀ Back</button></div>`;
    }
    return `<div class="logo">${patch('rockoon', 'Rockoon Battle')}</div><h3 class="title">Rockoon Battle</h3>
      <p>Lift off from the hillside. Send your rocket through the sky ring. Highest score after the last round wins.</p>
      <div class="row col"><button type="button" class="go big" data-act="to-local">${icon('crew')} Play on this computer</button><button type="button" class="go big alt" data-act="to-online">${icon('globe')} Play online</button></div>`;
  }

  function present() {
    const now = Date.now();
    return [...snaps.entries()].filter(([id]) => id === me || now - (seen.get(id) ?? 0) < 10_000)
      .sort((a, b) => a[1].joined - b[1].joined || (a[0] < b[0] ? -1 : 1));
  }

  function lobbyHtml() {
    if (!link || link.status !== 'live' || !snaps.has(me)) {
      const offline = link?.status === 'offline';
      return offline
        ? `<h3>Online play is not working right now</h3><p>${esc(netDetail || 'We could not reach the game server.')}</p><div class="row"><button type="button" class="go big" data-act="quit">${icon('crew')} Play on this computer</button></div>`
        : `<h3>Connecting…</h3><div class="row"><button type="button" data-act="quit">Cancel</button></div>`;
    }
    const people = present();
    const creator = link.room === PUBLIC_ROOM ? people[0]?.[0] === me : snapOf(me).creator;
    const list = people.map(([id, s]) => `<li>${id === me ? '🙂 ' : '👤 '}${esc(s.cs)}${id === me ? ' (you)' : ''}</li>`).join('');
    const canStart = creator && people.length >= 2;
    const code = esc(link.room).split('').map(c => `<span>${c}</span>`).join('');
    return `<p class="t-label">Room code</p><p class="bigcode" aria-label="Room code ${esc(link.room.split('').join(' '))}">${code}</p>
      <p>${creator ? 'Tell your friends this code so they can join.' : 'You are in! Waiting for the room maker to press Start.'}</p>
      <ol class="people" aria-label="Players here">${list}</ol>
      <details data-rockoon-invite><summary>Share room link and QR</summary><label>Invite link <input readonly data-invite-link></label><button type="button" data-copy-invite>Copy link</button><canvas role="img" aria-label="Room invite QR code"></canvas></details>
      <div class="row">${creator ? `<button type="button" class="go big" data-act="start"${canStart ? '' : ' disabled'}>${canStart ? `${icon('start')} Start` : 'Waiting for a friend…'}</button>` : ''}
      <button type="button" data-act="quit">Leave</button></div>`;
  }

  function scoresHtml() {
    return `<ol class="people">${[...match!.players].sort((a, b) => b.score - a.score)
      .map(p => `<li><i style="background:${p.color}"></i> ${esc(p.name)}: ${p.score} points, ${p.bullseyes} bullseyes, ${p.credits} credits</li>`).join('')}</ol>`;
  }

  function shopHtml() {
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
      return `<li class="card${poor ? ' poor' : ''}">${rocketSvg(w.id, 48)}<b>${esc(w.name)}</b><span class="say">${esc(`Scan +${w.radius} px · ${w.impact.name}`)}</span>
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
    void startOnline(code, false);
  }

  overlay.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.target as HTMLElement).matches('[data-code]')) { e.preventDefault(); joinTyped(); }
  });
  overlay.addEventListener('click', e => {
    const invite = (e.target as HTMLElement).closest<HTMLElement>('[data-rockoon-invite]');
    if (invite && !invite.dataset.ready) {
      invite.dataset.ready = 'true';
      setupInvite(invite, new URL(location.href));
    }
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
    else if (act === 'public') void startOnline(PUBLIC_ROOM, false);
    else if (act === 'create') void startOnline(Room.newRoomCode(cryptoRandom), true);
    else if (act === 'join') joinTyped();
    else if (act === 'start') hostStart();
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
      snapOf(id).shops[match!.round + 1] = shopPick[id] ?? [];
      publish();
      step();
    }
  });

  const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  const bringIntoView = () => {
    const r = root.getBoundingClientRect();
    if (Math.abs(r.top) > 4) root.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  // ---- starting and leaving ----
  function startLocal(n: number) {
    snaps.clear(); seen.clear();
    const order = Array.from({ length: Math.max(2, Math.min(4, n || 2)) }, (_, i) => String(i + 1).padStart(12, '0'));
    const names: Record<string, string> = {};
    order.forEach((id, i) => { names[id] = `Player ${i + 1}`; snaps.set(id, { cs: names[id], joined: i, turns: {}, shops: {} }); });
    host = { seed: crypto.getRandomValues(new Uint32Array(1))[0], rounds: roundsFor(order.length), order, names };
    mine = order;
    mode = 'local';
    match = Room.matchFor(host);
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
  /** Saves this tab's seat (player id and ticket, which a token renewal may change). */
  let keepSeat: (() => void) | null = null;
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
    const { RoomLink } = await import('./net').catch(() => ({ RoomLink: null })).finally(done);
    if (abandoned()) return; // went back, left, or already joined while the code loaded
    if (!RoomLink) { menuNote = 'Online play could not load. Try playing on this computer.'; return renderOverlay(); }
    // The seat (player id and ticket) this tab held in this room before a reload, so a player in
    // a match keeps playing instead of coming back as a watcher. Only one tab may use a seat: a
    // tab opened from this one carries a copy of it, and two players under one id would clash.
    let store: Storage | undefined;
    try { store = sessionStorage; } catch { /* storage blocked: no seat to keep */ }
    let saved = freshSeatRoom === code ? null : loadSeat(store, code);
    releaseSeat?.(); releaseSeat = null;
    if (saved) {
      joining = true;
      const claim = await claimSeat(seatLocks(), code, saved.player).finally(done);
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
    snaps.clear(); seen.clear();
    host = null; match = null; banner = null; shopPick = {}; paused = false; lastTurnKey = '';
    const fragment = new URLSearchParams(location.hash.slice(1));
    const existingKey = fragment.get('room') === code ? fragment.get('key') : null;
    if (code !== PUBLIC_ROOM && !creator && !validInviteKey(existingKey)) {
      releaseSeat?.(); releaseSeat = null;
      menuStep = 'join';
      menuNote = 'Open the full private invite link or scan its QR code.';
      return renderOverlay();
    }
    mode = 'online';
    const next = new URL(location.href);
    const room = new URLSearchParams({ room: code });
    if (code !== PUBLIC_ROOM) {
      room.set('key', creator ? inviteKey() : existingKey!);
      next.searchParams.set('private', '1');
    } else next.searchParams.delete('private');
    next.hash = room.toString();
    history.replaceState(null, '', next);
    // Was this page already in this room before a reload? (Session storage survives a reload of
    // the same tab, nothing else.)
    firstLive = true; notLiveSince = null;
    try {
      rejoiningRoom = sessionStorage.getItem('rockoon-room') === code;
      sessionStorage.setItem('rockoon-room', code);
    } catch { rejoiningRoom = false; }
    const thisLink: RoomLink = link = new RoomLink(code, {
      status(s: LinkStatus, detail?: string) {
        if (link !== thisLink) return; // a room this screen has already left
        if (s === 'live') {
          liveSince = Date.now();
          // Catch up only on evidence this screen may have missed turns: back after more than a
          // few seconds offline, or this page reloaded into a room it was already in. A token
          // renewal or the first connection to a new room isn't that.
          const wasAway = notLiveSince !== null && liveSince - notLiveSince > 5_000;
          rejoinedSession = wasAway || (firstLive && rejoiningRoom);
          if (rejoinedSession) catchUpUntil = liveSince + 30_000;
          if (wasAway || firstLive) metSinceLive.clear();
          firstLive = false; notLiveSince = null;
        } else notLiveSince ??= Date.now();
        netDetail = detail ?? '';
        net.textContent = s === 'live' ? `Room ${code}, you are ${thisLink.callsign}` : s === 'connecting' ? (detail || 'Connecting…') : s === 'offline' ? 'Offline' : '';
        render();
      },
      peer(id: string, snap: Snapshot) {
        snaps.set(id, snap as Snap);
        if (match) renderHud();
        seen.set(id, Date.now());
        // The first word from a player since this screen went live, carrying history this screen
        // hasn't played: catch up from it for a while (see roomView).
        // Only after this screen itself came back (it may have missed turns), and only for a
        // player in this match carrying the same match settings. A screen that has been here all
        // along has missed nothing, so history it hasn't seen is not a reason to catch up.
        const s = snap as Snap;
        if (rejoinedSession && host && match && host.order.includes(id) && !metSinceLive.has(id) && (!s.host || JSON.stringify(s.host) === JSON.stringify(host))) {
          metSinceLive.add(id);
          // Shots this screen hasn't played, or a shop it hasn't (a stand-in may have closed one
          // without this screen's picks): either way it must catch up before sending its own.
          const unplayedShot = Object.keys(s.log ?? {}).some(k => Number(k) >= match!.log.length);
          const unplayedShop = Object.keys(s.shopLog ?? {}).some(r => Number(r) > match!.round && !match!.played?.[`S${Number(r)}`]);
          if (unplayedShot || unplayedShop) catchUpUntil = Math.max(catchUpUntil, Date.now() + 30_000);
        }
        adoptHost();
        step();
      },
      // A player's broadcast also goes away for a moment whenever a connection renews, so
      // leaving is judged only by how long it has been since their last snapshot (goneIds).
      leave() { render(); },
    }, undefined, saved ?? undefined);
    bringIntoView();
    const ok = await thisLink.start();
    if (!ok || link !== thisLink) return;
    me = link.player;
    mine = [me];
    // Back in the seat this tab held: it is still the room maker if it was, and keeps its place.
    const kept = saved?.player === me ? saved : null;
    if (kept?.creator) creator = true;
    if (!kept) {
      // A new seat: claim it, so a tab opened from this one starts its own instead of sharing it.
      releaseSeat?.(); releaseSeat = null;
      void claimSeat(seatLocks(), code, me).then(claim => {
        const release = typeof claim === 'function' ? claim : null;
        if (link === thisLink) releaseSeat = release; else release?.();
      });
    }
    if (freshSeatRoom === code) freshSeatRoom = null;
    const joined = kept?.joined ?? Date.now();
    // Requests and history this player sent before a reload are not restored: peers may have
    // settled them differently while it was away. It catches up from the room, and re-sends a
    // turn or shop the room is still waiting on.
    if (!snaps.has(me)) snaps.set(me, { p: Room.ROOM_PROTOCOL, cs: link.callsign, joined, creator, turns: {}, shops: {} });
    keepSeat = () => {
      // A renewal that came back with a different id (its ticket no longer valid) is not this
      // seat: keep the saved one rather than pair this seat's id with another seat's ticket.
      if (store && link === thisLink && thisLink.player === me) saveSeat(store, code, { player: me, ticket: thisLink.ticket, creator, joined });
    };
    keepSeat();
    publish();
    render();
  }

  /** Follows the room's match once it starts: from the creator, or, if the creator has left,
   * from any player in the match who carries a copy. */
  function adoptHost() {
    if (host) return;
    const carriers = [...snaps].filter(([id, s]) => s.host && s.host.order.includes(id) && s.host.names[id] === s.cs);
    // The creator's settings first; without the creator, the settings most players carry. (A
    // made-up copy can only mislead a screen that has no other copy to compare with, and it
    // can't change anyone else's match.)
    const byCreator = carriers.find(([id, s]) => s.creator && s.host!.order[0] === id);
    const groups = new Map<string, typeof carriers>();
    for (const c of carriers) { const key = JSON.stringify(c[1].host); groups.set(key, [...(groups.get(key) ?? []), c]); }
    const best = [...groups.values()].sort((a, b) => b.length - a.length)[0];
    const pick = byCreator ?? best?.[0];
    if (!pick) return;
    host = pick[1].host!;
    adoptedAt = Date.now();
    // Picking up a match already under way is catching up; a match that has only just started
    // (nothing recorded yet, as when this screen starts it) is not.
    if ([...snaps.values()].some(s => Object.keys(s.log ?? {}).length || Object.keys(s.shopLog ?? {}).length)) catchUpUntil = adoptedAt + 30_000;
    // Catch up without animating everything that already happened.
    match = Room.replay(host, snaps, roomView()).match;
    say(host.order.includes(me) ? 'The game has started.' : 'The game has started. You are watching.');
  }

  function hostStart() {
    const people = present().slice(0, G.MAX_PLAYERS);
    if (people.length < 2) return;
    const order = [me, ...people.map(([id]) => id).filter(id => id !== me)].slice(0, G.MAX_PLAYERS);
    const names = Object.fromEntries(order.map(id => [id, snapOf(id).cs]));
    snapOf(me).host = { seed: crypto.getRandomValues(new Uint32Array(1))[0], rounds: roundsFor(order.length), order, names };
    snapOf(me).log = {};
    snapOf(me).shopLog = {};
    publish();
    adoptHost();
    step();
  }

  function quit() {
    link?.stop(); link = null;
    joinAttempt++; joining = false;
    releaseSeat?.(); releaseSeat = null; keepSeat = null;
    try { sessionStorage.removeItem('rockoon-room'); } catch { /* storage blocked */ }
    mode = 'menu'; menuStep = 'home'; host = null; match = null; anim = null; ascent = null; remoteRise = null; banner = null; paused = false; drag = null;
    snaps.clear(); seen.clear(); mine = []; me = ''; lastTurnKey = '';
    pauseBtn.setAttribute('aria-pressed', 'false');
    net.textContent = '';
    if (location.hash) history.replaceState(null, '', location.pathname);
    render();
  }

  // Re-check the room now and then: players who have gone, and the host's committed turns.
  setInterval(() => { if (mode === 'online') { if (!anim) step(); else renderOverlay(); } }, 5_000);

  // Leaving or reloading the page: close the relay session now. Left to time out, the relay keeps
  // it for several seconds, and a reloaded page coming back under the same player id collides
  // with it (a duplicate announce), which makes the relay drop everyone's sessions for a while.
  let parked = false;
  addEventListener('pagehide', e => {
    if (!link) return;
    link.stop(); link = null;
    // Kept in the back/forward cache: coming back reloads, which resumes the seat.
    parked = e.persisted;
  });
  root.addEventListener('click', event => {
    if (mode !== 'online') return;
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#step-"]');
    if (!link) return;
    event.preventDefault();
    document.getElementById(link.hash.slice(1))?.scrollIntoView({ block: 'start' });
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
  const stopHold = () => { clearTimeout(hold); hold = undefined; };
  hud.controls.addEventListener('pointerdown', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-adj]');
    if (!btn || btn.disabled || e.button !== 0 || !e.isPrimary) return;
    stopHold();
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
    hold = setTimeout(again, 350);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hud.controls.addEventListener(ev, stopHold);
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
    if (mode === 'menu' || howto) return;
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
      case 'm': case 'M': if (!e.repeat) toggleSound(); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  window.addEventListener('hashchange', () => {
    if (mode !== 'menu' || link) return;
    const code = new URLSearchParams(location.hash.slice(1)).get('room')?.toUpperCase() ?? '';
    if (!Room.ROOM_CODE.test(code)) return;
    joinCode = code;
    menuStep = 'join';
    menuNote = '';
    render();
  });

  render();
  // Reloaded into a room this tab has a seat in: go straight back in, without pressing Join.
  {
    const code = joinCode.toUpperCase();
    let saved = null;
    try { saved = Room.ROOM_CODE.test(code) ? loadSeat(sessionStorage, code) : null; } catch { /* storage blocked */ }
    if (saved) void startOnline(code, false, true);
    else if (Room.ROOM_CODE.test(code)) { menuStep = 'join'; render(); }
  }
}
