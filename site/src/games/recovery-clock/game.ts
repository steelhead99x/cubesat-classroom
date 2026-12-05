import { drawCloud, driftCloud } from '../clouds.mjs';
// Recovery Clock: drawing, input and juice. The rules are in logic.mjs; the shared frame
// (levels, overlay, sound, the class view over MoQ) is in ../field-kit.ts.
import * as R from './logic.mjs';
import { STEPS } from './steps.mjs';
import { patch } from '../patches.mjs';
import { mountKit, W, H, type Kit } from '../field-kit';

type Level = (typeof R.LEVELS)[number];
type Game = ReturnType<typeof R.createGame>;

const motorOf = (level: Level) => (R.MOTORS as Record<string, typeof R.MOTORS.C6>)[level.motor];
const root = document.querySelector<HTMLElement>('[data-rc]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const pick = { tilt: 0, chute: 45 };
  const view = { top: 80 };
  const trail: { x: number; h: number }[] = [];
  let lastCloudFrame = 0;
  const clouds = Array.from({ length: 6 }, (_, i) => ({ x: i * 120 + 30, y: 30 + (i % 3) * 28, s: 0.7 + (i % 2) * 0.5 }));
  let lastBeep = 0, landPuff = 0, levelNow: Level = R.LEVELS[0];
  const phaseSteps = [...root.querySelectorAll<HTMLElement>('[data-flight-phase]')];
  let displayedPhase = 'pad';

  const X0 = -130, X1 = 270, GROUND = 352;
  const px = (x: number) => ((x - X0) / (X1 - X0)) * W;
  const scaleY = () => 300 / Math.max(60, view.top);
  const py = (h: number) => GROUND - h * scaleY();

  function syncPicks(level: Level) {
    if (!level.chutes.includes(pick.chute)) pick.chute = level.chute;
    if (!(level.tilts ?? [0]).includes(pick.tilt)) pick.tilt = level.tilt ?? 0;
    root.querySelectorAll<HTMLButtonElement>('[data-chute]').forEach(b => {
      const id = Number(b.dataset.chute);
      b.hidden = !level.chutes.includes(id);
      b.setAttribute('aria-pressed', String(id === pick.chute));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-tilt]').forEach(b => {
      const d = Number(b.dataset.tilt);
      b.hidden = !(level.tilts ?? [0]).includes(d);
      b.setAttribute('aria-pressed', String(d === pick.tilt));
    });
    const tiltGroup = $('[data-tilt-group]');
    if (tiltGroup) tiltGroup.hidden = (level.tilts ?? [0]).length < 2;
  }

  const helpHtml = `<ol class="steps">${STEPS.map((s, i) => `<li><strong>${i + 1}.</strong><span><b>${s.title}.</b> ${s.text}</span></li>`).join('')}</ol>`;

  const kit: Kit<Game> = mountKit<Level, Game>({
    id: 'recovery-clock',
    root,
    levels: R.LEVELS,
    field: { unit: 'seconds', max: 3600, tolerance: 3, tool: 'timer' },
    helpHtml,
    create(level) {
      levelNow = level;
      syncPicks(level);
      const g = R.createGame(level, Math.floor(Math.random() * 1000));
      R.setChute(g, pick.chute);
      R.setTilt(g, pick.tilt);
      R.launch(g);
      trail.length = 0; view.top = 80; lastBeep = 0; landPuff = 0;
      return g;
    },
    step(g, dt) { R.step(g, dt); },
    idleHtml(level) {
      levelNow = level;
      syncPicks(level);
      const motor = motorOf(level);
      return `<div class="card slim">${patch('recovery', 'Recovery Clock')}<h3>${level.name}</h3><p class="goal">${level.summary}</p>
        <p class="facts">${motor.name} motor · rocket ${Math.round(level.empty * 1000)} g · wind ${level.wind}${level.gust ? '±' + level.gust : ''} m/s</p>
        <div class="row"><button type="button" class="go" data-act="start">Launch</button><button type="button" data-act="help">How to play</button></div></div>`;
    },
    scoreText(g, level) { return `${level.name}: ${g.score} pts, ${g.landV.toFixed(1)} m/s, ${Math.round(g.distance)} m from flags`; },
    resultMetrics(g) {
      return [
        { label: 'Opened at', value: g.openH < 0 ? 'Never opened' : `${Math.round(g.openH)} m` },
        { label: 'Landing speed', value: `${g.landV.toFixed(1)} m/s` },
        { label: 'From the flags', value: `${Math.round(g.distance)} m` },
      ];
    },
    key(ev, g) {
      const k = ev.key;
      if ((k === ' ' || k === 'o' || k === 'O') && g) { tryOpen(); return true; }
      if ((k === 'c' || k === 'C') && !kit.running) { cycle('chute'); return true; }
      if ((k === 't' || k === 'T') && !kit.running) { cycle('tilt'); return true; }
      return false;
    },
    juice(g, feel, k) {
      for (const e of g.events.splice(0)) {
        if (e === 'launch') { feel.noise(0.65, 0.038); feel.tone(155, 0.62, 'triangle', 0.03, 0, 78); feel.buzz(40); k.shake(4); }
        if (e === 'eject') {
          lastBeep = g.flightT;
          feel.noise(0.11, 0.05);
          feel.tone(880, 0.18, 'triangle', 0.043, 0, 490);
          feel.buzz([20, 30, 20]);
          k.flash('#ffffff');
          k.announce('Chute out. Tap to open it.');
        }
        if (e === 'open') { feel.tone(440, 0.27, 'sine', 0.048, 0, 940); feel.buzz(25); k.flash('#ffd23f'); k.announce(`Chute open at ${Math.round(g.openH)} metres.`); }
        if (e === 'land') { landPuff = performance.now(); feel.noise(0.16, g.landV > R.SAFE_MS ? 0.07 : 0.03); k.shake(g.landV > R.SAFE_MS ? 10 : 3); }
      }
      // Altimeter beeps while the wrapped rocket falls: faster as the ground gets close.
      if (g.phase === 'falling') {
        const gap = Math.max(0.26, Math.min(0.8, g.h / 200));
        if (g.flightT - lastBeep > gap) { lastBeep = g.flightT; feel.tone(g.h < 40 ? 1160 : 760, 0.06, 'sine', 0.03); }
      }
      if (trail.length === 0 || Math.hypot(g.x - trail[trail.length - 1].x, g.h - trail[trail.length - 1].h) > 4) {
        trail.push({ x: g.x, h: g.h }); if (trail.length > 220) trail.shift();
      }
    },
    hud(g, level, paused) {
      levelNow = level;
      const set = (sel: string, t: string) => { const el = $(sel); if (el && el.textContent !== t) el.textContent = t; };
      const phase = g?.ended ? 'landed' : g?.phase === 'boost' || g?.phase === 'coast' ? 'ascent' : g?.phase ?? 'pad';
      if (phase !== displayedPhase) {
        displayedPhase = phase;
        for (const item of phaseSteps) {
          if (item.dataset.flightPhase === phase) item.setAttribute('aria-current', 'step');
          else item.removeAttribute('aria-current');
        }
      }
      set('[data-speed-label]', phase === 'ascent' || phase === 'pad' ? 'Vertical speed' : phase === 'landed' ? 'Landing speed' : 'Fall speed');
      set('[data-alt]', g ? `${Math.max(0, Math.round(g.h))} m` : '0 m');
      set('[data-speed]', g ? `${Math.abs(g.vy).toFixed(1)} m/s` : '—');
      set('[data-wind]', `${R.windAt(level, 10, g?.flightT ?? 0, g?.seed ?? 1).toFixed(1)} m/s`);
      set('[data-flight]', g ? `${g.flightT.toFixed(1)} s` : '0.0 s');
      const deploy = $<HTMLButtonElement>('[data-deploy]');
      if (deploy) {
        deploy.disabled = paused || !g || g.ended || g.phase !== 'falling';
        deploy.textContent = !g || g.ended ? 'Open chute' : g.phase === 'falling' ? 'Open chute!' : g.phase === 'canopy' ? 'Chute open' : 'Wait for the chute';
        deploy.classList.toggle('hot', !deploy.disabled);
      }
      root.querySelectorAll<HTMLButtonElement>('[data-chute],[data-tilt]').forEach(b => { b.disabled = !!g && !g.ended; });
      set('[data-now]', !g ? 'Launch, then wait for Chute out.'
        : g.ended ? 'Flight ended. Check the result on the field.'
        : paused ? 'Paused. Resume to continue.'
        : g.phase === 'boost' ? `Motor burning: ${motorOf(level).name}.`
        : g.phase === 'coast' ? `Coasting up. Ejection in ${Math.max(0, motorOf(level).burn + motorOf(level).delay - g.flightT).toFixed(1)} s.`
        : g.phase === 'falling' ? 'Chute out, still wrapped. Open it when you are ready.'
        : `Under the chute. Touchdown in about ${(g.h / Math.max(0.5, Math.abs(g.vy))).toFixed(0)} s.`);
    },
    draw(ctx, g, level, now, reduced, big) { drawScene(ctx, g, level, now, reduced, big); },
  });

  function cycle(which: 'chute' | 'tilt') {
    const level = levelNow;
    if (which === 'chute') { const list = level.chutes; pick.chute = list[(list.indexOf(pick.chute) + 1) % list.length]; }
    else { const list = level.tilts ?? [0]; pick.tilt = list[(list.indexOf(pick.tilt) + 1) % list.length]; }
    syncPicks(level); kit.feel.tap(); kit.refresh();
  }
  function tryOpen() {
    const g = kit.game;
    if (kit.running && g && R.openChute(g)) kit.refresh();
  }
  root.querySelectorAll<HTMLButtonElement>('[data-chute]').forEach(b => b.addEventListener('click', () => { pick.chute = Number(b.dataset.chute); syncPicks(levelNow); kit.feel.tap(); kit.refresh(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-tilt]').forEach(b => b.addEventListener('click', () => { pick.tilt = Number(b.dataset.tilt); syncPicks(levelNow); kit.feel.tap(); kit.refresh(); }));
  $('[data-deploy]')?.addEventListener('click', tryOpen);
  kit.canvas.addEventListener('pointerdown', ev => { if (kit.game && !kit.game.ended && kit.running) { ev.preventDefault(); tryOpen(); } });

  // ---- Drawing ----
  function drawScene(ctx: CanvasRenderingContext2D, g: Game | null, level: Level, now: number, reduced: boolean, big: number) {
    const target = g ? Math.max(80, (g.phase === 'boost' || g.phase === 'coast' ? Math.max(g.h, g.apogee) * 1.25 : Math.max(g.h * 1.3, 80))) : 80;
    view.top += (target - view.top) * 0.06;
    const t = now / 1000;
    const wind = R.windAt(level, 10, g?.flightT ?? t, g?.seed ?? 1);

    // Sky and clouds that move with the wind.
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#6596c7'); sky.addColorStop(1, '#e5effb');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, GROUND);
    ctx.fillStyle = 'rgba(245,251,255,.72)';
    const cloudDt = lastCloudFrame ? Math.max(0, Math.min(.05, (now - lastCloudFrame) / 1000)) : 0;
    lastCloudFrame = now;
    for (const c of clouds) {
      const size = 22 * c.s;
      if (!reduced) c.x = driftCloud(c.x, wind * 3 * c.s, cloudDt, 0, W, size * 1.6);
      drawCloud(ctx, c.x, c.y, size);
    }

    // Altitude ladder.
    ctx.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
    const stepM = view.top > 220 ? 100 : view.top > 110 ? 50 : 20;
    for (let m = stepM; m < view.top * 1.4; m += stepM) {
      const y = py(m); if (y < 12) break;
      ctx.strokeStyle = 'rgba(11,18,64,.18)'; ctx.beginPath(); ctx.moveTo(26, y); ctx.lineTo(W, y); ctx.stroke();
      ctx.fillStyle = 'rgba(11,18,64,.7)'; ctx.fillText(`${m} m`, 4, y - 2);
    }

    // Ground: pond upwind, the field, then trees or a road downwind.
    ctx.fillStyle = '#397052'; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = '#2f6fb3'; ctx.fillRect(0, GROUND, px(level.pondX), H - GROUND);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 4; i++) ctx.fillRect(8 + i * 22 + (reduced ? 0 : Math.sin(t + i) * 3), GROUND + 14 + (i % 2) * 12, 12, 2);
    if (level.hazard === 'road') {
      ctx.fillStyle = '#4a4f5a'; ctx.fillRect(px(level.hazardX), GROUND, W - px(level.hazardX), H - GROUND);
      ctx.fillStyle = '#ffd23f'; for (let x = px(level.hazardX) + 6; x < W; x += 22) ctx.fillRect(x, GROUND + 22, 12, 3);
      const carX = px(level.hazardX) + ((t * 60) % (W - px(level.hazardX) + 40)) - 20;
      ctx.fillStyle = '#ea0303'; ctx.fillRect(carX, GROUND + 6, 26, 10); ctx.fillStyle = '#111'; ctx.fillRect(carX + 4, GROUND + 15, 5, 4); ctx.fillRect(carX + 17, GROUND + 15, 5, 4);
    } else {
      for (let x = px(level.hazardX); x < W + 20; x += 18) {
        const hgt = 34 + ((x * 7) % 17);
        ctx.fillStyle = '#5b3a1e'; ctx.fillRect(x + 6, GROUND - 10, 5, 12);
        ctx.fillStyle = '#1f5a2a'; ctx.beginPath(); ctx.moveTo(x - 4, GROUND - 6); ctx.lineTo(x + 8.5, GROUND - hgt); ctx.lineTo(x + 21, GROUND - 6); ctx.fill();
      }
    }
    // Recovery zone: flags, the ring and the centre.
    const zx = px(level.zoneX), zr = (level.zoneR / (X1 - X0)) * W;
    ctx.fillStyle = '#ecf4ff'; ctx.fillRect(zx - zr, GROUND, zr * 2, 5);
    ctx.fillStyle = '#a43549'; ctx.fillRect(zx - zr / 3, GROUND, (zr * 2) / 3, 5);
    ctx.fillStyle = '#122446'; ctx.font = '700 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center'; ctx.fillText('LANDING ZONE', zx, GROUND + 21); ctx.textAlign = 'start';
    for (const fx of [zx - zr, zx + zr]) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, GROUND); ctx.lineTo(fx, GROUND - 20); ctx.stroke();
      ctx.fillStyle = '#ea0303'; ctx.beginPath(); ctx.moveTo(fx, GROUND - 20); ctx.lineTo(fx + 11, GROUND - 16); ctx.lineTo(fx, GROUND - 12); ctx.fill();
    }
    ctx.lineWidth = 1;

    // Launch pad, rod and windsock.
    const padX = px(0);
    const tiltDeg = g ? g.tilt : pick.tilt;
    ctx.strokeStyle = '#d0d6e8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(padX, GROUND); ctx.lineTo(padX - Math.sin(tiltDeg * Math.PI / 180) * 26, GROUND - Math.cos(tiltDeg * Math.PI / 180) * 26); ctx.stroke();
    ctx.fillStyle = '#5c6378'; ctx.fillRect(padX - 9, GROUND - 4, 18, 4);
    const sockX = padX + 40;
    ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(sockX, GROUND); ctx.lineTo(sockX, GROUND - 30); ctx.stroke();
    const sockLen = 6 + Math.min(1, wind / 7) * 22;
    const droop = (1 - Math.min(1, wind / 7)) * 14;
    ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(sockX, GROUND - 34); ctx.lineTo(sockX + sockLen, GROUND - 31 + droop); ctx.lineTo(sockX, GROUND - 27); ctx.fill();
    ctx.lineWidth = 1;

    // Hint: where it would land if the chute opened now.
    if (g && level.hint && (g.phase === 'falling' || g.phase === 'canopy') && !g.ended) {
      const land = R.predictLanding(g);
      if (land !== null) {
        const lx = px(land);
        ctx.strokeStyle = 'rgba(11,18,64,.55)'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(lx, GROUND); ctx.lineTo(lx, GROUND - 40); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = '#0b1240';
        ctx.beginPath();
        ctx.moveTo(lx - 4, GROUND - 10); ctx.lineTo(lx + 4, GROUND - 2);
        ctx.moveTo(lx + 4, GROUND - 10); ctx.lineTo(lx - 4, GROUND - 2);
        ctx.stroke();
      }
    }

    // Trail.
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < trail.length; i++) { const p = trail[i]; ctx.globalAlpha = (i / trail.length) * 0.8; ctx.beginPath(); ctx.arc(px(p.x), py(p.h), 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;

    // The rocket.
    const rx = g ? px(g.x) : padX - Math.sin(tiltDeg * Math.PI / 180) * 10;
    const ry = g ? Math.min(GROUND - 2, py(g.h)) : GROUND - 10;
    const offTop = ry < 8;
    const drawY = offTop ? 14 : ry;
    let angle = g ? g.pitch : -tiltDeg * Math.PI / 180;
    if (g && g.phase === 'falling') angle = reduced ? Math.PI * 0.6 : g.flightT * 9;
    if (g && g.phase === 'canopy') angle = reduced ? 0 : Math.sin(now / 400) * 0.12;
    if (g && g.ended) angle = g.outcome === 'safe' || g.outcome === 'hard' ? Math.PI / 2 : 1.2;
    if (g && g.phase === 'canopy') {
      const chute = R.CHUTES.find(c => c.id === g.chute) ?? R.CHUTES[1];
      const r = (10 + chute.diameter * 28) * Math.min(1, 0.25 + g.inflate);
      const cy = drawY - 34;
      ctx.strokeStyle = 'rgba(30,30,30,.7)';
      for (const dx of [-r, -r / 3, r / 3, r]) { ctx.beginPath(); ctx.moveTo(rx + dx, cy); ctx.lineTo(rx, drawY - 8); ctx.stroke(); }
      ctx.fillStyle = '#ea0303'; ctx.beginPath(); ctx.ellipse(rx, cy, r, r * 0.55, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(rx, cy, r * 0.42, r * 0.55, 0, Math.PI, 0); ctx.fill();
    }
    ctx.save(); ctx.translate(rx, drawY); ctx.rotate(angle);
    ctx.fillStyle = '#f3f4fa'; ctx.fillRect(-3, -14, 6, 22);
    ctx.fillStyle = '#ea0303'; ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(0, -22); ctx.lineTo(3, -14); ctx.fill();
    ctx.fillStyle = '#01017f'; ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-8, 10); ctx.lineTo(-3, 8); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, 2); ctx.lineTo(8, 10); ctx.lineTo(3, 8); ctx.fill();
    if (g && g.phase === 'boost') {
      const f = 10 + (reduced ? 4 : Math.random() * 8);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(0, 8 + f); ctx.lineTo(3, 8); ctx.fill();
    }
    ctx.restore();
    if (offTop) { ctx.fillStyle = '#0b1240'; ctx.font = '700 11px "IBM Plex Mono", monospace'; ctx.fillText(`▲ ${Math.round(g!.h)} m`, rx - 22, 30); }

    // Landing puff.
    if (g && g.ended && landPuff && now - landPuff < 700 && !reduced) {
      const k = (now - landPuff) / 700;
      ctx.fillStyle = `rgba(120,90,60,${0.5 * (1 - k)})`;
      ctx.beginPath(); ctx.ellipse(rx, GROUND - 2, 8 + k * 30, 4 + k * 8, 0, 0, Math.PI * 2); ctx.fill();
    }

    // HUD. On a small screen the numbers under the stage carry the detail, so keep this short and big.
    const mono = (px: number) => `700 ${Math.round(px * big)}px "IBM Plex Mono", ui-monospace, monospace`;
    const hudText = big > 1.3 ? `${Math.max(0, Math.round(g?.h ?? 0))} m` : `T+${(g?.flightT ?? 0).toFixed(1)}s  ALT ${Math.max(0, Math.round(g?.h ?? 0))}m  WIND ${wind.toFixed(1)}`;
    ctx.font = mono(12);
    const hw = ctx.measureText(hudText).width + 16 * big;
    ctx.fillStyle = 'rgba(8,12,40,.78)'; ctx.fillRect(W - hw - 8, 8, hw, 24 * big);
    ctx.fillStyle = '#fff'; ctx.fillText(hudText, W - hw, 8 + 17 * big);
    if (g && R.warpFor(g) > 1) {
      ctx.font = mono(11); const tw = ctx.measureText(`${R.WARP}× time`).width + 12 * big;
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(W - tw - 8, 14 + 24 * big, tw, 20 * big); ctx.fillStyle = '#0b1240'; ctx.fillText(`${R.WARP}× time`, W - tw - 2, 14 + 38 * big);
    }
    if (g && g.phase === 'falling' && !g.ended) {
      const bw = 230 * Math.min(big, 1.6), bh = 30 * Math.min(big, 1.6);
      ctx.fillStyle = '#972d40'; ctx.fillRect(W / 2 - bw / 2, 70, bw, bh);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(15 * Math.min(big, 1.6))}px "IBM Plex Sans", ui-sans-serif, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText('Chute out! Tap to open', W / 2, 70 + bh * 0.68); ctx.textAlign = 'start';
    }
    if (!g) {
      ctx.font = mono(12); const label = `Rod ${pick.tilt}° · Chute ${pick.chute} cm`; const lw = ctx.measureText(label).width + 16 * big;
      ctx.fillStyle = 'rgba(8,12,40,.78)'; ctx.fillRect(8, 8, lw, 24 * big);
      ctx.fillStyle = '#fff'; ctx.fillText(label, 16, 8 + 17 * big);
    }
  }
}
