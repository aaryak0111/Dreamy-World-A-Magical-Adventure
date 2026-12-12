/* Dreamy World – A Little Adventure, A Big Dream. Vanilla JS + Canvas. */
(() => {
'use strict';
const C = document.getElementById('game'), X = C.getContext('2d'), W = 960, H = 540;
C.width = W; C.height = H;
const $ = id => document.getElementById(id), app = $('app');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let best = store.get('dw_best', 0), unlocked = store.get('dw_unlocked', 1), muted = store.get('dw_muted', false);

/* ---------- Audio (WebAudio synth, no files) ---------- */
let AC = null, musicT = null, ni = 0;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, d = .15, type = 'sine', v = .07, slide = 0, delay = 0) {
  if (muted) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .02);
}
const sfx = {
  jump: () => tone(380, .18, 'square', .04, 300),
  star: () => { tone(880, .1, 'triangle', .08); tone(1320, .15, 'triangle', .07, 0, .07); },
  hit: () => tone(220, .3, 'sawtooth', .07, -140),
  stomp: () => tone(300, .12, 'square', .06, 220),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .25, 'triangle', .08, 0, i * .12)),
  click: () => tone(660, .07, 'triangle', .05),
  over: () => [400, 330, 260, 180].forEach((f, i) => tone(f, .3, 'sawtooth', .05, 0, i * .18))
};
const notes = [523, 587, 659, 784, 880, 784, 659, 587];
function music(on) {
  clearInterval(musicT); musicT = null;
  if (on) musicT = setInterval(() => {
    if (state === 'play') { tone(notes[ni % 8] / 2, .5, 'sine', .022); if (ni % 2 === 0) tone(notes[(ni * 3) % 8], .3, 'triangle', .012); }
    ni++;
  }, 420);
}

/* ---------- Level generation (deterministic, always reachable) ---------- */
const NAMES = ['Cotton Candy Meadow', 'Lavender Forest', 'Starlight Skies', 'Moonlit Palace'];
const TH = [['#ffd6f0', '#d9c2ff', '#bfe3ff'], ['#c9b6ff', '#a5b8ff', '#ffd0ec'], ['#8f7be0', '#d89bf0', '#ffc7e0'], ['#2b1b5e', '#6a3fb5', '#ff9ad5']];
const TREE = ['#b48ae8', '#8f7be0', '#6f5fcf', '#4a3396'];
function rng(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function build(n) {
  const r = rng(n * 7919 + 13), L = { n, plats: [], stars: [], foes: [], spikes: [], orbs: [], total: 0 };
  L.plats.push({ x: 0, y: 440, w: 380, bx: 0, mv: 0, dx: 0 });
  let x = 380, y = 440; const count = 12 + n * 5;
  for (let i = 0; i < count; i++) {
    let mv = n > 0 && i > 1 && i < count - 1 && r() < .14 + n * .04;
    let gap = 70 + r() * (35 + n * 12); if (mv) gap *= .6;
    y = clamp(y + clamp((r() - .5) * 190, -80, 95), 190, 470);
    const w = Math.max(110, 120 + r() * 150 - n * 14);
    const p = { x: x + gap, y, w, bx: x + gap, mv: mv ? 50 : 0, sp: 1 + r() * 1.2, ph: r() * 6, dx: 0 };
    const prev = L.plats[L.plats.length - 1];
    if (r() < .35 + n * .08 && !mv) L.orbs.push({ x: (prev.x + prev.w + p.x) / 2, y0: Math.min(prev.y, y) - 110, amp: 30, sp: 1.5 + r(), ph: r() * 6 });
    L.plats.push(p); x = p.x + w + (mv ? 50 : 0);
    if (!mv && i > 0 && w >= 170 && r() < .3 + n * .1) L.foes.push({ p, x: p.x + 20, dir: 1, w: 34, h: 28, alive: true });
    else if (!mv && i > 0 && w >= 170 && r() < .15 + n * .06) L.spikes.push({ p, x: p.x + w / 2 - 18, w: 36, h: 18 });
  }
  const last = { x: x + 90, y: Math.min(y, 400), w: 320, bx: x + 90, mv: 0, dx: 0 };
  L.plats.push(last);
  L.goal = { x: last.x + 220, y: last.y - 70 };
  L.width = last.x + last.w + 80;
  L.plats.forEach((p, i) => {
    if (i === 0 || p.mv || i === L.plats.length - 1) return;
    for (let j = 0; j < Math.floor(p.w / 55); j++) L.stars.push({ x: p.x + 30 + j * 55, y: p.y - 50, got: false, ph: j });
  });
  for (let i = 1; i < L.plats.length - 1; i += 3) { const a = L.plats[i], b = L.plats[i + 1]; if (!a.mv && !b.mv) L.stars.push({ x: (a.x + a.w + b.x) / 2, y: Math.min(a.y, b.y) - 80, got: false, ph: i }); }
  L.total = L.stars.length;
  return L;
}

/* ---------- State ---------- */
let state = 'menu', lv = null, level = 0, score = 0, lives = 3, collected = 0, T = 0, cam = 0, shake = 0, check = null;
const P = { x: 0, y: 0, vx: 0, vy: 0, w: 28, h: 36, g: false, face: 1, coy: 0, buf: 0, inv: 0, sq: 0, ride: null };
const keys = { l: false, r: false, j: false };
const parts = [];
const SD = Array.from({ length: 70 }, (_, i) => { const r = rng(i + 5); return { x: r() * W, y: r() * 300, r: 1.5 + r() * 3, sp: 1 + r() * 2, ph: r() * 6 }; });
const CL = Array.from({ length: 7 }, (_, i) => { const r = rng(i * 31 + 2); return { x: r() * (W + 300), y: 40 + r() * 190, s: .7 + r() * .9, sp: 6 + r() * 10 }; });

function burst(x, y, col, n = 10, spd = 160) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = Math.random() * spd; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, l: .5 + Math.random() * .5, m: 1, c: col, s: 2 + Math.random() * 3 }); }
}
function hearts() { $('lives').textContent = '❤'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives)); }
function setScore() { $('score').textContent = score; }
function show(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === 's-' + name));
  app.classList.toggle('playing', state === 'play' || state === 'pause');
}
function setState(s, scr) { state = s; show(scr || null); }

function loadLevel(n) {
  level = n; lv = build(n); collected = 0; cam = 0; parts.length = 0;
  P.x = 60; P.y = lv.plats[0].y - P.h; P.vx = P.vy = 0; P.inv = 0; P.ride = null; P.g = true; P.buf = 0;
  check = { x: 60, y: P.y };
  $('lvlname').textContent = (n + 1) + '. ' + NAMES[n]; hearts(); setScore(); $('bar').style.width = '0';
  setState('play'); music(!muted);
}
function startRun(n) { score = 0; lives = 3; loadLevel(n); }

function lose() {
  best = Math.max(best, score); store.set('dw_best', best); sfx.over(); music(false);
  $('overStats').innerHTML = `Score <b>${score}</b> · Best <b>${best}</b><br>${NAMES[level]}`;
  setState('over', 'over');
}
function hurt() {
  if (P.inv > 0) return;
  lives--; hearts(); sfx.hit(); shake = .3; P.inv = 1.6; P.vy = -380; P.vx = -P.face * 200;
  burst(P.x + P.w / 2, P.y + P.h / 2, '#ff6fb5', 14);
  if (lives <= 0) lose();
}
function fall() {
  lives--; hearts(); sfx.hit(); shake = .3;
  if (lives <= 0) { lose(); return; }
  P.x = check.x; P.y = check.y; P.vx = P.vy = 0; P.inv = 1.5; P.ride = null;
}
function clearLevel() {
  const bonus = lives * 100 + Math.round(collected / Math.max(1, lv.total) * 200);
  score += bonus; best = Math.max(best, score); store.set('dw_best', best);
  unlocked = Math.max(unlocked, level + 2); store.set('dw_unlocked', Math.min(unlocked, NAMES.length));
  sfx.win(); burst(lv.goal.x, lv.goal.y, '#fff', 40, 300); setScore();
  if (level >= NAMES.length - 1) {
    $('winStats').innerHTML = `Final score <b>${score}</b> · Best <b>${best}</b>`;
    setState('win', 'win'); music(false);
  } else {
    $('clearTitle').textContent = NAMES[level] + ' complete!';
    $('clearStats').innerHTML = `Stars <b>${collected}/${lv.total}</b> · Hearts <b>${lives}</b><br>Bonus <b>+${bonus}</b> · Score <b>${score}</b>`;
    setState('clear', 'clear');
  }
}
function togglePause() {
  if (state === 'play') { setState('pause', 'pause'); } else if (state === 'pause') { setState('play'); }
}

/* ---------- Update ---------- */
function update(dt) {
  for (const p of lv.plats) if (p.mv) { const nx = p.bx + Math.sin(T * p.sp + p.ph) * p.mv; p.dx = nx - p.x; p.x = nx; }
  const dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
  if (dir) { P.vx += dir * (P.g ? 2600 : 1700) * dt; P.face = dir; }
  else P.vx -= Math.sign(P.vx) * Math.min(Math.abs(P.vx), (P.g ? 2200 : 900) * dt);
  P.vx = clamp(P.vx, -250, 250);
  if (P.ride) P.x += P.ride.dx;
  P.buf -= dt; P.inv -= dt; P.sq *= Math.pow(.001, dt); shake = Math.max(0, shake - dt);
  if (P.buf > 0 && P.coy > 0) { P.vy = -640; P.coy = 0; P.buf = 0; P.g = false; P.ride = null; P.sq = -1; sfx.jump(); burst(P.x + P.w / 2, P.y + P.h, '#fff', 6, 80); }
  if (!keys.j && P.vy < -260) P.vy = -260;
  P.vy = Math.min(P.vy + 1600 * dt, 900);
  const pb = P.y + P.h, wasG = P.g;
  P.x = clamp(P.x + P.vx * dt, 0, lv.width - P.w); P.y += P.vy * dt;
  P.g = false; P.ride = null;
  if (P.vy >= 0) for (const p of lv.plats) {
    if (P.x + P.w > p.x + 4 && P.x < p.x + p.w - 4 && pb <= p.y + 6 && P.y + P.h >= p.y) {
      P.y = p.y - P.h; P.vy = 0; P.g = true; P.ride = p;
      if (!p.mv) check = { x: clamp(P.x, p.x + 10, p.x + p.w - P.w - 10), y: P.y };
      break;
    }
  }
  if (P.g && !wasG) { P.sq = 1; burst(P.x + P.w / 2, P.y + P.h, '#fff', 5, 70); }
  P.coy = P.g ? .1 : P.coy - dt;
  const cx = P.x + P.w / 2, cy = P.y + P.h / 2;
  // stars
  for (const s of lv.stars) if (!s.got && Math.hypot(s.x - cx, s.y - cy) < 28) { s.got = true; collected++; score += 10; setScore(); sfx.star(); burst(s.x, s.y, '#ffe27a', 12); }
  // foes
  for (const f of lv.foes) if (f.alive) {
    f.x += f.dir * (50 + lv.n * 12) * dt;
    if (f.x < f.p.x + 4) { f.x = f.p.x + 4; f.dir = 1; } if (f.x > f.p.x + f.p.w - f.w - 4) { f.x = f.p.x + f.p.w - f.w - 4; f.dir = -1; }
    f.y = f.p.y - f.h;
    if (P.x + P.w > f.x && P.x < f.x + f.w && P.y + P.h > f.y && P.y < f.y + f.h) {
      if (P.vy > 0 && pb <= f.y + 12) { f.alive = false; P.vy = -480; score += 50; setScore(); sfx.stomp(); burst(f.x + f.w / 2, f.y + 10, '#b79cff', 14); }
      else hurt();
    }
  }
  for (const s of lv.spikes) { const y = s.p.y - s.h; if (P.x + P.w - 6 > s.x && P.x + 6 < s.x + s.w && P.y + P.h > y + 4 && P.y < y + s.h) hurt(); }
  for (const o of lv.orbs) { o.y = o.y0 + Math.sin(T * o.sp + o.ph) * o.amp; if (Math.hypot(o.x - cx, o.y - cy) < 26) hurt(); }
  if (Math.hypot(lv.goal.x - cx, lv.goal.y - cy) < 46 && state === 'play') { clearLevel(); return; }
  if (P.y > H + 150 && state === 'play') fall();
  cam += (clamp(P.x - W * .4, 0, lv.width - W) - cam) * Math.min(1, dt * 8);
  $('bar').style.width = clamp(P.x / lv.goal.x * 100, 0, 100) + '%';
}

/* ---------- Drawing ---------- */
function star(x, y, r, rot = 0) {
  X.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; X.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  X.closePath();
}
function rr(x, y, w, h, r) { X.beginPath(); X.moveTo(x + r, y); X.arcTo(x + w, y, x + w, y + h, r); X.arcTo(x + w, y + h, x, y + h, r); X.arcTo(x, y + h, x, y, r); X.arcTo(x, y, x + w, y, r); X.closePath(); }
function bg(n, cx) {
  const t = TH[n], g = X.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, t[0]); g.addColorStop(.6, t[1]); g.addColorStop(1, t[2]); X.fillStyle = g; X.fillRect(0, 0, W, H);
  X.fillStyle = '#fff';
  for (const s of SD) { X.globalAlpha = (.35 + .65 * Math.abs(Math.sin(T * s.sp + s.ph))) * (n >= 2 ? 1 : .6); star(((s.x - cx * .05) % W + W) % W, s.y, s.r, T * .3); X.fill(); }
  X.globalAlpha = 1;
  const mg = X.createRadialGradient(780, 110, 10, 780, 110, 120);
  mg.addColorStop(0, 'rgba(255,255,255,.95)'); mg.addColorStop(.3, 'rgba(255,240,255,.5)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
  X.fillStyle = mg; X.fillRect(620, 0, 340, 260);
  X.fillStyle = n === 3 ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.7)';
  for (const c of CL) {
    const px = (((c.x - cx * .15 + T * c.sp) % (W + 300)) + W + 300) % (W + 300) - 150, s = c.s * 30;
    X.beginPath(); X.arc(px, c.y, s, 0, 7); X.arc(px + s * 1.1, c.y - s * .5, s * 1.2, 0, 7); X.arc(px + s * 2.3, c.y, s, 0, 7); X.fill();
    rr(px - s, c.y, s * 4.3, s, s / 2); X.fill();
  }
  // hills
  X.fillStyle = n === 3 ? 'rgba(60,30,120,.6)' : 'rgba(255,255,255,.35)';
  X.beginPath(); X.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) X.lineTo(x, 400 + Math.sin((x + cx * .3) / 140) * 35);
  X.lineTo(W, H); X.fill();
  // magical forest
  const off = cx * .5, k0 = Math.floor(off / 90);
  for (let i = -1; i < 13; i++) {
    const k = i + k0, tx = i * 90 - (off % 90) + 20, h = 80 + ((k * 37) % 5 + 5) % 5 * 16, by = 470;
    X.fillStyle = TREE[n]; X.globalAlpha = .75;
    for (let j = 0; j < 3; j++) { X.beginPath(); X.moveTo(tx - 34 + j * 6, by - j * h * .3); X.lineTo(tx + 20, by - h * .55 - j * h * .3); X.lineTo(tx + 74 - j * 6, by - j * h * .3); X.fill(); }
    X.globalAlpha = .5 + .5 * Math.sin(T * 2 + k); X.fillStyle = '#fff6a8'; X.beginPath(); X.arc(tx + 20, by - h * 1.05, 3, 0, 7); X.fill();
    X.globalAlpha = 1;
  }
}
function platform(p) {
  X.save(); X.shadowColor = 'rgba(255,255,255,.7)'; X.shadowBlur = 14;
  const g = X.createLinearGradient(0, p.y, 0, p.y + 40); g.addColorStop(0, p.mv ? '#8fd0ff' : '#c9b2ff'); g.addColorStop(1, p.mv ? '#6aa8f0' : '#8f7be0');
  X.fillStyle = g; rr(p.x, p.y, p.w, 36, 12); X.fill(); X.shadowBlur = 0;
  X.fillStyle = p.mv ? '#d4f0ff' : '#ff9ed2'; rr(p.x - 3, p.y - 3, p.w + 6, 14, 7); X.fill();
  X.fillStyle = 'rgba(255,255,255,.7)';
  for (let x = p.x + 14; x < p.x + p.w - 8; x += 38) { X.beginPath(); X.arc(x, p.y + 20 + (x % 3) * 3, 3, 0, 7); X.fill(); }
  X.restore();
}
function eyes(x, y, d) {
  X.fillStyle = '#fff'; X.beginPath(); X.arc(x - 5, y, 4.5, 0, 7); X.arc(x + 5, y, 4.5, 0, 7); X.fill();
  X.fillStyle = '#3a2a66'; X.beginPath(); X.arc(x - 5 + d, y, 2.4, 0, 7); X.arc(x + 5 + d, y, 2.4, 0, 7); X.fill();
}
function drawPlayer() {
  const moving = P.g && Math.abs(P.vx) > 20, bob = moving ? Math.abs(Math.sin(T * 14)) * 3 : Math.sin(T * 3) * 1;
  X.save(); if (P.inv > 0 && Math.floor(T * 20) % 2) X.globalAlpha = .4;
  X.translate(P.x + P.w / 2, P.y + P.h - bob); X.scale(P.face * (1 + P.sq * .25), 1 - P.sq * .25);
  X.shadowColor = '#ffc2e6'; X.shadowBlur = 14;
  X.fillStyle = '#ffb3d9';
  for (const s of [-1, 1]) { X.save(); X.translate(s * 9, -34); X.rotate(s * .2 + (P.vy < 0 ? s * .2 : 0)); X.beginPath(); X.ellipse(0, -6, 5.5, 13, 0, 0, 7); X.fill(); X.fillStyle = '#fff'; X.beginPath(); X.ellipse(0, -5, 2.5, 8, 0, 0, 7); X.fill(); X.fillStyle = '#ffb3d9'; X.restore(); }
  X.beginPath(); X.ellipse(0, -17, 17, 18, 0, 0, 7); X.fill(); X.shadowBlur = 0;
  X.fillStyle = '#ff8cc0'; X.beginPath(); X.ellipse(-8, -2, 6, 4, 0, 0, 7); X.ellipse(8, -2, 6, 4, 0, 0, 7); X.fill();
  eyes(2, -21, 1.5);
  X.fillStyle = 'rgba(255,90,160,.45)'; X.beginPath(); X.ellipse(-8, -13, 4, 2.5, 0, 0, 7); X.ellipse(13, -13, 4, 2.5, 0, 0, 7); X.fill();
  X.strokeStyle = '#a0457d'; X.lineWidth = 1.6; X.beginPath(); X.arc(3, -14, 3, .2, Math.PI - .2); X.stroke();
  X.fillStyle = '#ffe27a'; star(0, -34, 5, T); X.fill();
  X.restore();
}
function drawFoe(f) {
  const cx = f.x + f.w / 2, sq = Math.sin(T * 6 + f.x) * 2;
  X.save(); X.shadowColor = '#b79cff'; X.shadowBlur = 10; X.fillStyle = '#8a6fd8';
  X.beginPath(); X.ellipse(cx, f.y + f.h - 12 + sq / 2, 19, 15 - sq, 0, Math.PI, 0); X.rect(cx - 19, f.y + f.h - 12 + sq / 2, 38, 12 - sq / 2); X.fill(); X.shadowBlur = 0;
  eyes(cx, f.y + 14, f.dir * 1.5);
  X.strokeStyle = '#3a2a66'; X.lineWidth = 2; X.beginPath(); X.moveTo(cx - 10, f.y + 6); X.lineTo(cx - 2, f.y + 9); X.moveTo(cx + 10, f.y + 6); X.lineTo(cx + 2, f.y + 9); X.stroke();
  X.restore();
}
function drawSpike(s) {
  const y = s.p.y;
  X.save(); X.shadowColor = '#e0b8ff'; X.shadowBlur = 12; X.fillStyle = '#c58bff';
  for (let i = 0; i < 3; i++) { const x = s.x + i * 12; X.beginPath(); X.moveTo(x, y); X.lineTo(x + 6, y - s.h); X.lineTo(x + 12, y); X.fill(); }
  X.fillStyle = 'rgba(255,255,255,.6)'; X.beginPath(); X.moveTo(s.x + 18, y); X.lineTo(s.x + 18, y - s.h + 4); X.lineTo(s.x + 21, y); X.fill(); X.restore();
}
function drawOrb(o) {
  const g = X.createRadialGradient(o.x, o.y, 2, o.x, o.y, 26);
  g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ff6fb5'); g.addColorStop(1, 'rgba(255,111,181,0)');
  X.fillStyle = g; X.beginPath(); X.arc(o.x, o.y, 26, 0, 7); X.fill();
  X.fillStyle = '#7a1f5c'; star(o.x, o.y, 9, T * 2); X.fill();
}
function drawPortal(g) {
  X.save(); X.translate(g.x, g.y);
  const gl = X.createRadialGradient(0, 0, 5, 0, 0, 70); gl.addColorStop(0, 'rgba(255,255,255,.9)'); gl.addColorStop(1, 'rgba(255,158,210,0)');
  X.fillStyle = gl; X.beginPath(); X.arc(0, 0, 70, 0, 7); X.fill();
  for (let i = 0; i < 4; i++) { X.strokeStyle = ['#ff6fb5', '#b79cff', '#8fd0ff', '#fff'][i]; X.lineWidth = 4; X.beginPath(); X.ellipse(0, 0, 14 + i * 7, 30 + i * 3, T * (i % 2 ? 1 : -1) * .8 + i, 0, 5); X.stroke(); }
  X.fillStyle = '#ffe27a'; star(0, 0, 11 + Math.sin(T * 4) * 2, T); X.fill(); X.restore();
}
function drawWorld() {
  bg(lv.n, cam);
  const sx = shake > 0 ? (Math.random() - .5) * 8 : 0, sy = shake > 0 ? (Math.random() - .5) * 8 : 0;
  X.save(); X.translate(-Math.round(cam) + sx, sy);
  for (const p of lv.plats) if (p.x + p.w > cam - 20 && p.x < cam + W + 20) platform(p);
  for (const s of lv.spikes) drawSpike(s);
  drawPortal(lv.goal);
  X.save(); X.shadowColor = '#fff2a8'; X.shadowBlur = 14;
  for (const s of lv.stars) if (!s.got && s.x > cam - 30 && s.x < cam + W + 30) { X.fillStyle = '#ffe27a'; star(s.x, s.y + Math.sin(T * 3 + s.ph) * 4, 13, Math.sin(T * 2 + s.ph) * .3); X.fill(); }
  X.restore();
  for (const f of lv.foes) if (f.alive) drawFoe(f);
  for (const o of lv.orbs) drawOrb(o);
  if (state !== 'over') drawPlayer();
  for (const p of parts) { X.globalAlpha = clamp(p.l / p.m, 0, 1); X.fillStyle = p.c; X.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  X.globalAlpha = 1; X.restore();
}

/* ---------- Main loop ---------- */
let last = 0;
function loop(ts) {
  const dt = Math.min(.033, (ts - last) / 1000 || 0); last = ts; T += dt;
  if (state === 'play') update(dt);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; if (p.l <= 0) parts.splice(i, 1); }
  if (lv && state !== 'menu' && state !== 'levels' && state !== 'how') drawWorld();
  else { bg(0, T * 60); }
  requestAnimationFrame(loop);
}

/* ---------- UI wiring ---------- */
function refreshMenu() {
  $('bestMenu').textContent = best;
  const grid = $('lvlgrid'); grid.innerHTML = '';
  NAMES.forEach((nm, i) => {
    const b = document.createElement('button'); b.disabled = i >= unlocked;
    b.innerHTML = `<b>${i < unlocked ? i + 1 : '🔒'}</b>${nm}`;
    b.onclick = () => { sfx.click(); ac(); startRun(i); };
    grid.appendChild(b);
  });
}
function goMenu() { state = 'menu'; music(false); refreshMenu(); show('menu'); }
function go(name) { sfx.click(); if (name === 'menu') goMenu(); else { state = name; if (name === 'levels') refreshMenu(); show(name); } }
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
$('bPlay').onclick = () => { ac(); sfx.click(); startRun(0); };
$('bLevels').onclick = () => { ac(); go('levels'); };
$('bHow').onclick = () => go('how');
$('bResume').onclick = () => { sfx.click(); togglePause(); };
$('bRestart').onclick = () => { sfx.click(); startRun(level); };
$('bQuit').onclick = () => go('menu');
$('bNext').onclick = () => { sfx.click(); loadLevel(level + 1); };
$('bRetry').onclick = () => { sfx.click(); startRun(level); };
$('bAgain').onclick = () => { sfx.click(); startRun(0); };
$('btnPause').onclick = () => { sfx.click(); togglePause(); };
$('btnSound').onclick = () => {
  muted = !muted; store.set('dw_muted', muted); $('btnSound').textContent = muted ? '🔇' : '🔊';
  if (!muted) { ac(); sfx.click(); } music(!muted && state === 'play');
};
$('btnSound').textContent = muted ? '🔇' : '🔊';

const KM = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'j', w: 'j', W: 'j', ' ': 'j' };
addEventListener('keydown', e => {
  const k = KM[e.key];
  if (k) { e.preventDefault(); if (k === 'j' && !keys.j && state === 'play') { P.buf = .12; } keys[k] = true; ac(); }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
});
addEventListener('keyup', e => { const k = KM[e.key]; if (k) keys[k] = false; });
addEventListener('blur', () => { keys.l = keys.r = keys.j = false; if (state === 'play') togglePause(); });
document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); ac(); if (k === 'j' && !keys.j) P.buf = .12; keys[k] = true; b.classList.add('on'); };
  const off = e => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, off));
  b.addEventListener('contextmenu', e => e.preventDefault());
});
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  app.style.width = W * s + 'px'; app.style.height = H * s + 'px'; app.style.fontSize = 16 * s + 'px';
}
addEventListener('resize', fit); addEventListener('orientationchange', fit); fit();
refreshMenu(); requestAnimationFrame(loop);
})();
