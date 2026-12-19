// Mission Control crew console. The station decides everything; this page shows it and
// sends the crew's actions. No account, nothing stored beyond this tab.
const $ = id => document.getElementById(id);
const ROLE_NAMES = { fd: 'Flight director', comms: 'Comms', power: 'Power and attitude', payload: 'Payload', all: 'All stations' };
const OWNER = { low_power: 'power', tumble: 'power', dropout: 'payload', lost_link: 'comms' };
const FAULT_NAMES = { low_power: 'Power', tumble: 'Attitude', dropout: 'Payload sensor', lost_link: 'Receiver' };
let role = sessionStorage.getItem('mc.role') || '';
let code = sessionStorage.getItem('mc.code') || '';
let s = null;
let pickedLevel = null;
let busy = false;
let lastFaults = new Map();
let lastPhase = '';
let lastLog = '';
let lastPhoto = 0;
let photoRequest = null;
let photoUrl = null;
let photoRetryAt = 0;
let sound = sessionStorage.getItem('mc.sound') !== 'off';
let audio;

// ---- sound and touch ------------------------------------------------------------
function tone(freqs, dur = 0.12, type = 'square', gain = 0.05) {
  if (!sound) return;
  try {
    audio ||= new AudioContext();
    let t = audio.currentTime;
    for (const f of freqs) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = gain;
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
      t += dur * 0.9;
    }
  } catch {}
}
const sfx = {
  alarm: () => tone([880, 660, 880, 660], 0.16, 'square', 0.06),
  good: () => tone([523, 659, 784, 1047], 0.09, 'triangle', 0.07),
  bad: () => tone([180, 140], 0.14, 'sawtooth', 0.05),
  aos: () => tone([440, 880], 0.18, 'sine', 0.08),
  click: () => tone([1200], 0.025, 'square', 0.02),
  shutter: () => tone([2400, 300], 0.05, 'square', 0.04),
};
const buzz = pattern => { try { navigator.vibrate?.(pattern); } catch {} };

// ---- network --------------------------------------------------------------------
async function api(path, body) {
  const opts = { headers: { 'x-crew-code': code } };
  if (body) Object.assign(opts, { method: 'POST', headers: { ...opts.headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const r = await fetch(path, opts);
  if (r.status === 401) { showCode(await r.text()); throw Error('code'); }
  return r;
}

// Use the same crew-code header as the console. An <img src> request cannot
// include it. Ignore late responses from an earlier pass or an older photo.
function updatePhoto({ version, state }) {
  if (!version) {
    lastPhoto = 0;
    photoRequest = null;
    photoRetryAt = 0;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    $('photo').removeAttribute('src');
    $('photo').hidden = true;
    $('photoEmpty').hidden = false;
    return;
  }
  if (state !== 'done' || version === lastPhoto || photoRequest?.version === version || Date.now() < photoRetryAt) return;
  const request = { version };
  photoRequest = request;
  loadPhoto(request);
}

async function loadPhoto(request) {
  let url;
  try {
    const response = await api(`/api/photo.jpg?v=${request.version}`);
    if (!response.ok || photoRequest !== request) return;
    url = URL.createObjectURL(await response.blob());
    const image = new Image();
    image.src = url;
    await image.decode();
    if (photoRequest !== request) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = url;
    url = null;
    $('photo').src = photoUrl;
    $('photo').hidden = false;
    $('photoEmpty').hidden = true;
    lastPhoto = request.version;
    const box = $('photo').parentElement;
    box.classList.remove('shot');
    void box.offsetWidth;
    box.classList.add('shot');
    sfx.shutter();
  } catch {
    // A later poll retries a dropped or incomplete JPEG.
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (photoRequest === request) {
      photoRequest = null;
      photoRetryAt = lastPhoto === request.version ? 0 : Date.now() + 2000;
    }
  }
}

async function act(action, value, faultId) {
  const r = await api('/api/act', { role: role === 'all' ? actorFor(action) : role, action, value: value ?? null, fault_id: faultId });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { flashMessage(j.message || 'Refused.', 'wait'); sfx.bad(); }
  else if (j.message) { flashMessage(j.message, 'ok'); sfx.click(); }
  poll(true);
}

// On the shared screen, each button acts for the station it belongs to.
function actorFor(action) {
  if (['start', 'abort', 'assign', 'go', 'nogo'].includes(action)) return 'fd';
  if (['az', 'el', 'tune', 'ping'].includes(action)) return 'comms';
  if (['safe', 'nominal', 'rate', 'detumble'].includes(action)) return 'power';
  if (action === 'status') return 'payload';
  return 'payload';
}

let messageUntil = 0;
function flashMessage(text, kind) {
  if (!text) return;
  messageUntil = Date.now() + 1800;
  const a = $('alarm');
  a.className = `alarm ${kind}`;
  a.textContent = text;
}

async function poll(once) {
  try {
    const r = await api('/api/state');
    if (r.ok) { s = await r.json(); render(); }
  } catch (e) {
    if (e.message !== 'code') { $('source').textContent = 'Station offline'; }
  }
  if (!once) setTimeout(poll, 250);
}

// ---- screens --------------------------------------------------------------------
function showCode(why) {
  $('code').hidden = false; $('pick').hidden = true; $('deck').hidden = true;
  $('codeNote').textContent = code ? why : '';
}
$('codeForm').addEventListener('submit', e => {
  e.preventDefault();
  code = $('codeInput').value.trim();
  sessionStorage.setItem('mc.code', code);
  $('code').hidden = true;
  choose(role);
});

function choose(r) {
  role = r;
  sessionStorage.setItem('mc.role', role);
  $('pick').hidden = !!role;
  $('deck').hidden = !role;
  $('roleSwitch').hidden = !role;
  const deck = $('deck');
  deck.dataset.role = role;
  for (const p of deck.querySelectorAll('.panel')) p.hidden = !p.dataset.for.split(' ').includes(role);
  try { audio ||= new AudioContext(); } catch {}
  if (s) render();
}
document.querySelectorAll('[data-role]').forEach(b => { if (b.tagName === 'BUTTON') b.addEventListener('click', () => choose(b.dataset.role)); });
$('roleSwitch').addEventListener('click', () => choose(''));
$('sound').addEventListener('click', () => {
  sound = !sound;
  sessionStorage.setItem('mc.sound', sound ? 'on' : 'off');
  $('sound').textContent = sound ? 'Sound on' : 'Sound off';
  $('sound').setAttribute('aria-pressed', String(sound));
});
$('sound').textContent = sound ? 'Sound on' : 'Sound off';

// Buttons: tap acts once; data-hold repeats while pressed (antenna and tuning).
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b || b.hasAttribute('data-hold') || b.disabled) return;
  let value = b.dataset.value !== undefined ? Number(b.dataset.value) : undefined;
  if (b.dataset.act === 'start') value = pickedLevel ?? s?.level ?? 0;
  if (b.dataset.act === 'go' || b.dataset.act === 'nogo') value = s?.go?.id;
  act(b.dataset.act, value);
});
for (const b of document.querySelectorAll('[data-hold]')) {
  let timer;
  const stop = () => { clearInterval(timer); timer = null; };
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (b.disabled) return;
    const go = () => act(b.dataset.act, Number(b.dataset.value));
    go(); stop(); timer = setInterval(go, 160);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(b.dataset.act, Number(b.dataset.value)); } });
}
// Arrow keys steer the antenna for comms on a laptop.
document.addEventListener('keydown', e => {
  if (!(role === 'comms' || role === 'all') || e.target.tagName === 'INPUT') return;
  const map = { ArrowLeft: ['az', -5], ArrowRight: ['az', 5], ArrowUp: ['el', 5], ArrowDown: ['el', -5] };
  if (map[e.key]) { e.preventDefault(); act(...map[e.key]); }
});

$('next').addEventListener('click', () => {
  pickedLevel = Math.min((s?.level ?? 0) + 1, (s?.levels.length ?? 1) - 1);
  act('start', pickedLevel);
});
$('saveLog').addEventListener('click', saveLog);

// ---- drawing --------------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; }
function xy([az, el]) {
  const r = (90 - Math.max(0, el)) / 90 * 135, a = az * Math.PI / 180;
  return [150 + r * Math.sin(a), 150 - r * Math.cos(a)];
}
let skyBuilt = '';
function drawSky() {
  const sky = $('sky');
  const key = `${s.level}`;
  if (skyBuilt !== key) {
    skyBuilt = key;
    sky.replaceChildren();
    for (const el of [0, 30, 60]) sky.append(svg('circle', { cx: 150, cy: 150, r: (90 - el) / 90 * 135, fill: 'none', stroke: '#35548a', 'stroke-width': el ? 1 : 2 }));
    sky.append(svg('path', { d: 'M150 15V285M15 150H285', stroke: '#26406c' }));
    for (const [t, x, y] of [['N', 150, 12], ['E', 290, 154], ['S', 150, 297], ['W', 8, 154]]) {
      const n = svg('text', { x, y, fill: '#a4c9ff', 'font-size': 11, 'text-anchor': 'middle', 'font-weight': 700 }); n.textContent = t; sky.append(n);
    }
    sky.append(svg('polyline', { id: 'trk', points: s.sky.track.map(p => xy(p).join(',')).join(' '), fill: 'none', stroke: '#ffcd51', 'stroke-width': 2, 'stroke-dasharray': '4 4', opacity: .7 }));
    sky.append(svg('circle', { id: 'beam', r: 20, fill: 'rgba(123,224,173,.18)', stroke: '#7be0ad', 'stroke-width': 2 }));
    sky.append(svg('line', { id: 'miss', stroke: '#ef6b6c', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
    sky.append(svg('circle', { id: 'satHalo', r: 12, fill: 'none', stroke: '#ffcd51', 'stroke-width': 2 }));
    sky.append(svg('circle', { id: 'sat', r: 6, fill: '#ffcd51' }));
  }
  const [sx, sy] = xy(s.sky.sat), [ax, ay] = xy(s.sky.ant);
  const up = s.sky.visible;
  for (const id of ['sat', 'satHalo']) { const n = $(id); n.setAttribute('cx', sx); n.setAttribute('cy', sy); n.style.opacity = up ? 1 : 0.35; }
  $('satHalo').setAttribute('r', s.sky.link ? 10 + (Date.now() / 120 % 8) : 12);
  $('satHalo').setAttribute('stroke', s.sky.link ? '#7be0ad' : '#ffcd51');
  const beam = $('beam');
  beam.setAttribute('cx', ax); beam.setAttribute('cy', ay);
  beam.setAttribute('r', s.sky.tolerance / 90 * 135);
  const miss = $('miss');
  miss.setAttribute('x1', ax); miss.setAttribute('y1', ay); miss.setAttribute('x2', sx); miss.setAttribute('y2', sy);
  miss.style.opacity = s.sky.error > s.sky.tolerance ? 1 : 0;
  $('skyNote').textContent = up ? `elevation ${s.sky.sat[1].toFixed(0)}°` : s.phase === 'countdown' ? 'rising soon' : 'below the horizon';
}

function drawStrips() {
  const p = s.progress * 100;
  for (const st of document.querySelectorAll('.strip')) {
    const [ecl, tgt, now] = st.children;
    if (s.power.eclipse) { const [a, b] = s.power.eclipse; ecl.style.left = `${Math.max(0, a) * 100}%`; ecl.style.width = `${(Math.min(1, b) - Math.max(0, a)) * 100}%`; }
    else ecl.style.width = '0';
    tgt.style.left = `${s.target[0] * 100}%`; tgt.style.width = `${(s.target[1] - s.target[0]) * 100}%`;
    now.style.left = `${p}%`;
  }
}

const fall = $('fall'), fctx = fall.getContext('2d');
function drawFall() {
  const w = fall.width, h = fall.height;
  fctx.drawImage(fall, 0, 1);
  const row = fctx.createImageData(w, 1);
  const x = khz => Math.round((khz + 15) / 30 * w);
  const cx = x(s.radio.carrier), tx = x(s.radio.tune);
  const strength = s.sky.visible ? Math.max(0.25, s.sky.signal) : 0;
  for (let i = 0; i < w; i++) {
    let v = 18 + Math.random() * 30;
    const d = Math.abs(i - cx);
    if (strength && d < 4) v += (220 - d * 40) * strength;
    const k = i * 4;
    row.data[k] = v * 0.5; row.data[k + 1] = v * 0.8; row.data[k + 2] = 40 + v; row.data[k + 3] = 255;
    if (Math.abs(i - tx) < 1) { row.data[k] = s.radio.locked ? 120 : 255; row.data[k + 1] = s.radio.locked ? 255 : 90; row.data[k + 2] = 120; }
  }
  fctx.putImageData(row, 0, 0);
}

function spark(canvas, values, max, color) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#eef4fb'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#d6343f'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, h - 22 / max * h); c.lineTo(w, h - 22 / max * h); c.stroke(); c.setLineDash([]);
  if (values.length < 2) return;
  c.strokeStyle = color; c.lineWidth = 2; c.beginPath();
  values.forEach((v, i) => { const X = i / (values.length - 1) * w, Y = h - (v / max) * (h - 4) - 2; i ? c.lineTo(X, Y) : c.moveTo(X, Y); });
  c.stroke();
}

// ---- rendering ------------------------------------------------------------------
const fmt = (v, d, unit) => v == null ? '—' : `${Number(v).toFixed(d)} ${unit}`;
function setDisabled(sel, off) { document.querySelectorAll(sel).forEach(b => { b.disabled = off; }); }

function faultCard(f, mine) {
  const el = document.createElement('div');
  const done = f.resolved != null;
  el.className = `fault${done ? ' done' : ''}${!f.assigned && !done ? ' waiting' : ''}`;
  const head = document.createElement('header');
  head.innerHTML = '<b></b><span></span>';
  head.firstChild.textContent = FAULT_NAMES[f.kind];
  if (f.injected && s.source === 'hardware bench') { const t = document.createElement('i'); t.className = 'tag'; t.textContent = 'station-made'; head.firstChild.append(t); }
  head.lastChild.textContent = done ? `fixed · +${f.points}` : `worth ${Math.max(100, Math.round(600 - 8 * (s.t - f.started)))}`;
  el.append(head);
  const p = document.createElement('p'); p.textContent = f.symptom; el.append(p);
  if (!f.assigned && !done && mine) {
    const w = document.createElement('p'); w.className = 'subtle'; w.textContent = 'Waiting for the flight director to hand you this alarm.'; el.append(w);
  }
  if ((f.assigned || done) && f.steps.length) {
    const ol = document.createElement('ol');
    for (const [text, ok] of f.steps) { const li = document.createElement('li'); li.textContent = text; if (ok) li.className = 'done'; ol.append(li); }
    el.append(ol);
  }
  return el;
}

function render() {
  if (!s) return;
  const bench = s.source === 'hardware bench';
  $('source').textContent = bench ? `Bench CubeSat · ${s.device ?? ''}` : 'Simulated FlatSat';
  $('source').className = `chip${bench ? ' bench' : ''}`;
  $('crewCode').hidden = !s.crew_code;
  if (s.crew_code) $('crewCode').textContent = `Crew code ${s.crew_code}`;
  if (!role) { $('pick').hidden = false; }
  const live = s.phase === 'countdown' || s.phase === 'pass';
  const lvl = s.levels[s.level];
  $('met').textContent = s.phase === 'countdown' ? `AOS in ${Math.ceil(s.countdown)}` : live ? s.met : 'T+00:00';
  $('passName').textContent = `${s.level + 1}. ${lvl.name}`;
  $('left').textContent = live ? `${Math.ceil(s.phase === 'countdown' ? s.countdown : s.pass_left)} s` : '—';
  $('score').textContent = s.score;
  const bars = [...$('bars').children], lit = s.sky.link ? Math.max(1, Math.round(s.sky.signal * 4)) : 0;
  bars.forEach((b, i) => b.classList.toggle('on', i < lit));
  $('bars').classList.toggle('weak', lit > 0 && lit < 3);

  // events: sounds and buzzes
  const faultsNow = new Map(s.faults.map(f => [f.id, f]));
  for (const f of s.faults) {
    const before = lastFaults.get(f.id);
    const mine = role === 'all' || role === 'fd' || OWNER[f.kind] === role;
    if (!before && mine) { sfx.alarm(); buzz([200, 80, 200]); }
    if (before && before.resolved == null && f.resolved != null) sfx.good();
    if (before && !before.assigned && f.assigned && OWNER[f.kind] === role) { sfx.alarm(); buzz([300]); }
  }
  lastFaults = faultsNow;
  if (s.phase !== lastPhase) {
    if (s.phase === 'pass') sfx.aos();
    if (s.phase === 'debrief') s.stars >= 2 ? sfx.good() : sfx.bad();
    lastPhase = s.phase;
  }
  const top = s.log[0];
  const logKey = top ? `${top.t}${top.text}` : '';
  if (logKey !== lastLog) { if (top?.tone === 'bad' && lastLog) sfx.bad(); lastLog = logKey; }

  // alarm banner
  if (Date.now() > messageUntil) {
    const a = $('alarm');
    const open = s.faults.filter(f => f.resolved == null);
    const waiting = open.find(f => !f.assigned);
    if (waiting) { a.className = 'alarm hot'; a.textContent = `MASTER ALARM · ${waiting.symptom}`; }
    else if (open.length) { a.className = 'alarm wait'; a.textContent = `${open.length} fault${open.length > 1 ? 's' : ''} being worked: ${open.map(f => FAULT_NAMES[f.kind]).join(', ')}`; }
    else if (s.phase === 'countdown') { a.className = 'alarm wait'; a.textContent = 'Comms: point the antenna where the yellow track starts. Stored data comes down the moment it rises.'; }
    else if (s.phase === 'pass') { a.className = 'alarm ok'; a.textContent = s.sky.link ? 'Link up. All stations nominal.' : 'No link. Comms, find the FlatSat.'; }
    else { a.className = 'alarm'; a.textContent = s.phase === 'lobby' ? 'Waiting for the flight director to start the pass.' : 'LOS. Debrief on screen.'; }
  }

  if (!role || $('deck').hidden) { renderDebrief(); return; }
  drawSky(); drawStrips(); drawFall();

  // FD
  $('fdLobby').hidden = live; $('fdLive').hidden = !live;
  const levels = $('levels');
  if (levels.childElementCount !== s.levels.length) {
    levels.replaceChildren(...s.levels.map((l, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'level'; b.dataset.level = i;
      b.innerHTML = '<b></b><em></em><span></span>';
      b.addEventListener('click', () => { pickedLevel = i; render(); });
      return b;
    }));
  }
  [...levels.children].forEach((b, i) => {
    const l = s.levels[i];
    b.children[0].textContent = `Pass ${i + 1}: ${l.name}`;
    b.children[1].textContent = '★'.repeat(l.best) + '☆'.repeat(3 - l.best);
    b.children[2].textContent = l.brief;
    b.classList.toggle('sel', i === (pickedLevel ?? s.level));
  });
  const alarms = $('fdAlarms');
  const open = s.faults.filter(f => f.resolved == null);
  alarms.replaceChildren(...open.map(f => {
    const card = faultCard({ ...f, steps: f.assigned ? f.steps : [] }, false);
    if (!f.assigned) {
      const row = document.createElement('div'); row.className = 'assign';
      for (const [label, v] of [['Comms', 1], ['Power', 2], ['Payload', 3]]) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
        b.addEventListener('click', () => act('assign', v, f.id)); row.append(b);
      }
      card.append(row);
    } else {
      const who = document.createElement('p'); who.className = 'subtle'; who.textContent = `With ${ROLE_NAMES[f.assigned]}.`; card.append(who);
    }
    return card;
  }));
  $('goCard').hidden = !s.go;
  if (s.go) {
    $('goWhat').textContent = s.go.what;
    $('goFacts').textContent = `Battery ${s.power.soc.toFixed(0)}% · spin ${s.spin.toFixed(1)}°/s · ${s.power.sunlit ? 'sunlit' : 'in shadow'} · ${s.over_target ? 'over the target now' : 'not over the target'}`;
  }
  $('prompts').replaceChildren(...s.prompts.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  $('gBatt').textContent = `${s.power.soc.toFixed(0)}%`;
  $('gSpin').textContent = `${s.spin.toFixed(1)}°/s`;
  $('gSci').textContent = `${s.science.filter(x => x.done).length}/${s.science.length} + ${s.photo.version ? 'photo' : 'no photo'}`;
  $('gMode').textContent = s.power.safe ? 'SAFE' : 'NOMINAL';

  // station fault cards
  for (const box of document.querySelectorAll('.faults')) {
    const own = box.dataset.owner;
    const list = s.faults.filter(f => OWNER[f.kind] === own && (f.resolved == null || s.t - f.resolved < 4));
    box.replaceChildren(...list.map(f => faultCard(f, true)));
  }

  // comms
  const err = $('err');
  err.textContent = s.sky.visible ? `${s.sky.error.toFixed(0)}° off` : '—';
  err.className = `err ${s.sky.visible ? (s.sky.error <= s.sky.tolerance ? 'good' : 'bad') : ''}`;
  $('antRead').textContent = `az ${s.sky.ant[0].toFixed(0)}° · el ${s.sky.ant[1].toFixed(0)}°`;
  $('satRead').textContent = s.sky.visible || s.phase === 'countdown' ? `az ${s.sky.sat[0].toFixed(0)}° · el ${s.sky.sat[1].toFixed(0)}°` : '—';
  $('sigRead').textContent = s.sky.link ? `${Math.round(s.sky.signal * 100)}%${s.sky.error > s.sky.tolerance ? ' · fading' : ''}` : 'no link';
  $('lockNote').textContent = s.radio.locked ? 'locked on the carrier' : 'LOST LOCK: tune onto the bright line';
  $('lockNote').style.color = s.radio.locked ? '' : 'var(--alarm)';
  $('tuneRead').textContent = `${s.radio.tune >= 0 ? '+' : ''}${s.radio.tune.toFixed(1)} kHz`;
  const lostLink = s.faults.some(f => f.kind === 'lost_link' && f.resolved == null);
  setDisabled('[data-act=tune]', !lostLink);
  setDisabled('.pad button', !live);
  setDisabled('[data-act=ping], [data-act=status], [data-act=sense], [data-act=safe], [data-act=nominal], [data-act=rate], [data-act=photo], [data-act=flag], [data-act=detumble]', s.phase !== 'pass');

  // power
  const soc = s.power.soc, fill = $('battFill');
  fill.style.width = `${Math.max(0, Math.min(100, soc))}%`;
  fill.className = soc < 25 ? 'low' : soc < 45 ? 'mid' : '';
  $('battText').textContent = `${soc.toFixed(0)}%`;
  const sun = $('sun');
  sun.textContent = s.power.sunlit ? 'Sunlight' : 'Shadow';
  sun.className = `sun${s.power.sunlit ? '' : ' dark'}`;
  spark($('battSpark'), s.history.map(h => h[1]), 100, '#258250');
  const loads = [
    ['Flight computer', s.power.safe ? 'low (SAFE)' : 'normal'],
    ['Telemetry', `every ${s.power.rate} s`],
    ['Heater', s.power.heater ? 'STUCK ON' : 'off', s.power.heater],
    ['Magnetorquers', s.power.detumble ? 'detumbling' : 'off', s.power.detumble],
  ];
  $('loads').replaceChildren(...loads.map(([k, v, hot]) => { const li = document.createElement('li'); li.innerHTML = '<span></span><b></b>'; li.firstChild.textContent = k; li.lastChild.textContent = v; if (hot) li.className = 'hot'; return li; }));
  document.querySelectorAll('[data-act=rate]').forEach(b => b.classList.toggle('sel', Number(b.dataset.value) === s.power.rate));
  $('spinRead').textContent = `${s.spin.toFixed(1)}°/s`;
  const sf = $('spinFill');
  sf.style.width = `${Math.min(100, s.spin / 30 * 100)}%`;
  sf.className = s.spin > 3 ? 'bad' : '';
  $('detumble').textContent = `Detumble: ${s.power.detumble ? 'on' : 'off'}`;
  $('detumble').classList.toggle('on', s.power.detumble);

  // payload
  $('science').replaceChildren(...s.science.map(x => { const li = document.createElement('li'); li.textContent = x.label; if (x.done) li.className = 'done'; return li; }));
  const t = s.telemetry;
  $('tTemp').textContent = fmt(t.temp_c, 1, '°C');
  $('tLight').textContent = t.light_lux == null ? (t.seq ? 'missing' : '—') : `${t.light_lux} lx`;
  $('tPress').textContent = fmt(t.pressure_hpa, 1, 'hPa');
  $('teleAge').textContent = t.age == null ? 'No telemetry yet' : `Reading #${t.seq} · ${t.age < 1.5 ? 'fresh' : `${t.age.toFixed(0)} s old`} · ${s.source}`;
  updatePhoto(s.photo);
  $('photoEmpty').textContent = { none: s.camera === false ? 'This board has no camera' : 'No photo yet', taking: 'Shutter…', downlinking: 'Downlinking…' }[s.photo.state] ?? 'No photo yet';
  const photoNote = [s.photo.verdict, s.photo.attempt_error].filter(Boolean).join(' ');
  $('photoNote').textContent = photoNote || (s.over_target ? 'The target is under the FlatSat now.' : 'The target crosses during the purple part of the pass.');

  // log
  const log = $('log');
  log.replaceChildren(...s.log.map(l => {
    const li = document.createElement('li');
    li.className = l.tone === 'alarm' ? 'alarm-t' : l.tone;
    const m = Math.floor(l.t / 60), sec = Math.floor(l.t % 60);
    li.innerHTML = '<span></span><b></b><span></span>';
    li.children[0].textContent = `${m}:${String(sec).padStart(2, '0')}`;
    li.children[1].textContent = l.who;
    li.children[2].textContent = l.text;
    return li;
  }));
  renderDebrief();
}

function renderDebrief() {
  const show = s.phase === 'debrief' && !!role;
  $('debrief').hidden = !show;
  if (!show) return;
  const lvl = s.levels[s.level];
  $('dbPass').textContent = `Pass ${s.level + 1} · ${lvl.name}`;
  $('dbTitle').textContent = s.lost ? 'Pass lost' : s.stars === 3 ? 'Clean pass' : s.stars ? 'Pass complete' : 'LOS with faults open';
  $('dbStars').innerHTML = [0, 1, 2].map(i => `<span class="${i < s.stars ? '' : 'off'}">★</span>`).join('');
  $('dbStars').setAttribute('aria-label', `${s.stars} of 3 stars`);
  $('dbLost').hidden = !s.lost; $('dbLost').textContent = s.lost ?? '';
  const rows = Object.entries(s.breakdown).map(([k, v]) => `<tr><td>${k}</td><td>${v > 0 ? '+' : ''}${v}</td></tr>`);
  rows.push(`<tr class="total"><td>Total (3 stars at ${lvl.three_star})</td><td>${s.score}</td></tr>`);
  $('dbPoints').innerHTML = rows.join('');
  $('dbFaults').replaceChildren(...s.faults.map(f => {
    const li = document.createElement('li');
    li.textContent = f.resolved != null ? `${FAULT_NAMES[f.kind]}: fixed in ${Math.round(f.resolved - f.started)} s (+${f.points})` : `${FAULT_NAMES[f.kind]}: still open at LOS`;
    return li;
  }));
  if (!s.science.every(x => x.done)) {
    const li = document.createElement('li'); li.textContent = `Science: ${s.science.filter(x => x.done).length} of ${s.science.length} readings`; $('dbFaults').append(li);
  }
  $('dbLesson').textContent = s.lesson ?? '';
  const fd = role === 'fd' || role === 'all';
  $('again').hidden = !fd; $('next').hidden = !fd || s.level >= s.levels.length - 1;
  $('dbWho').textContent = fd ? '' : 'The flight director starts the next pass.';
}

function saveLog() {
  const lvl = s.levels[s.level];
  const lines = [
    '# CubeSat Classroom · Mission Control crew log', '',
    `Pass ${s.level + 1}: ${lvl.name}`, `Date: ${new Date().toISOString().slice(0, 10)}`,
    `FlatSat: ${s.source}${s.device ? ` (${s.device})` : ''}. Battery, antenna and receiver are game models.`, '',
    `Score ${s.score}, ${s.stars} of 3 stars${s.lost ? ` (${s.lost})` : ''}`, '',
    '## Points', '', ...Object.entries(s.breakdown).map(([k, v]) => `- ${k}: ${v}`), '',
    '## Faults', '', ...s.faults.map(f => `- ${FAULT_NAMES[f.kind]}: ${f.resolved != null ? `fixed in ${Math.round(f.resolved - f.started)} s` : 'open at LOS'}${f.injected ? ' (made by the station)' : ''}`), '',
    '## What we would do differently next pass', '', '', '',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown' }));
  Object.assign(document.createElement('a'), { href: url, download: 'mission-control-crew-log.md' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

choose(role);
poll();
