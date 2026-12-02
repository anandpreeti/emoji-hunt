// Snack Snake: touch where you want the cute snake to go (hold and drag and it follows
// your finger; arrow keys work too) and steer it to its snacks.
// Bonk a wall or your own tail and it's over. The longer it grows, the more golden and
// sparkly it gets: "Shiny!", then "Golden!", then a crowned "Royal snake!". See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';

const SNACKS = ['🍓', '🍩', '🧁', '🍪', '🍒', '🍑', '🍉', '🍭', '🍰', '🥝'];
const COLS = 15;
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const MILESTONES = [
  { len: 12, text: 'Shiny! ✨' },
  { len: 20, text: 'Golden! 🌟' },
  { len: 27, text: 'Royal snake! 👑' },
];

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#garden');
const ctx = canvas.getContext('2d');
const scoreEl = $('#score');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const stepOverride = params.get('step') ? Number(params.get('step')) : null; // tests: ?step=20
const grow = Math.max(0, Number(params.get('grow')) || 0); // preview: ?grow=24 starts long (golden)

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('ss.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  eat: (n) => { tone(note(n % 12), 0.1, 'triangle', 0.1); tone(note((n % 12) + 7), 0.12, 'sine', 0.07, 0.05); },
  gold: () => [0, 4, 7, 12].forEach((s, i) => tone(note(s + 7), 0.2, 'triangle', 0.1, i * 0.05)),
  cheer: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.25, 'sine', 0.09, i * 0.06)),
  bonk: () => { tone(160, 0.25, 'square', 0.05); tone(110, 0.35, 'sine', 0.1, 0.08); },
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffd24d', '#ffb800', '#fff3b0', '#7cf0b0', '#5fd3ff', '#ff9ec7'], reduced });
const overlay = createOverlay();

const g = { rows: 0, cell: 0, ox: 0, oy: 0, w: 0, h: 0 };
let snake = [];
let prev = [];
let dir = 'right';
let queue = [];
let snack = null;
let score = 0;
let eaten = 0;
let stepMs = 150;
let acc = 0;
let dead = false;
let milestone = 0;
let sparkles = [];
let sparkleAcc = 0;
let target = null; // cell the snake is heading for (set by touch), or null = keep going

function setState(s) {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
}

function layout() {
  const r = boardEl.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = r.width * d;
  canvas.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  g.w = r.width;
  g.h = r.height;
  g.cell = Math.floor(Math.min((r.width - 8) / COLS, 40));
  g.rows = Math.max(10, Math.floor((r.height - 8) / g.cell));
  g.ox = (r.width - COLS * g.cell) / 2;
  g.oy = (r.height - g.rows * g.cell) / 2;
  Object.assign(boardEl.dataset, { cell: g.cell, ox: g.ox, oy: g.oy }); // for tests
}

// How golden the snake is: 0 at the start, 1 at length 26.
const shine = () => clamp((snake.length - 4) / 22, 0, 1);

// ---------- game flow ----------
function start() {
  sound.unlock();
  layout();
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 104729) : Math.random;
  const mid = Math.floor(g.rows / 2);
  snake = [];
  for (let i = 0, x = 5, y = mid, step = -1; i < 3 + grow; i++) { // body snakes back and down
    snake.push({ x, y });
    x += step;
    if (x < 0 || x >= COLS) { x -= step; y += 1; step = -step; }
  }
  prev = snake.map((p) => ({ ...p }));
  dir = 'right';
  queue = [];
  target = null;
  boardEl.dataset.dir = dir;
  score = 0;
  eaten = 0;
  milestone = MILESTONES.filter((m) => snake.length >= m.len).length;
  stepMs = stepOverride ?? 150;
  acc = 0;
  dead = false;
  sparkles = [];
  snack = { x: 8, y: mid, emoji: '🍓', golden: false }; // the first snack is always straight ahead
  scoreEl.textContent = '0';
  renderBest();
  setState('playing');
}

function turn(name) {
  if (body.dataset.state !== 'playing') return;
  const last = queue.length ? queue[queue.length - 1] : dir;
  const a = DIRS[name];
  const b = DIRS[last];
  if (name === last || (a.x === -b.x && a.y === -b.y)) return;
  if (queue.length < 2) queue.push(name);
}

function placeSnack(forceNormal = false) {
  const taken = new Set(snake.map((p) => `${p.x},${p.y}`));
  const free = [];
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < COLS; x++) if (!taken.has(`${x},${y}`)) free.push({ x, y });
  const spot = pick(free);
  const golden = !forceNormal && eaten > 0 && eaten % 5 === 0;
  snack = { ...spot, emoji: golden ? '⭐' : pick(SNACKS), golden, life: 6 };
}

const toScreen = (cx, cy) => {
  const r = boardEl.getBoundingClientRect();
  return { x: r.left + g.ox + (cx + 0.5) * g.cell, y: r.top + g.oy + (cy + 0.5) * g.cell };
};

const opposite = (a, b) => DIRS[a].x === -DIRS[b].x && DIRS[a].y === -DIRS[b].y;
const deadly = (name) => {
  const h = snake[0];
  const x = h.x + DIRS[name].x;
  const y = h.y + DIRS[name].y;
  return x < 0 || x >= COLS || y < 0 || y >= g.rows || snake.slice(0, -1).some((p) => p.x === x && p.y === y);
};

// Picks the next direction toward the touched cell. It never reverses into itself, and if
// the first choice would bonk while the other way toward the target is safe, it takes that.
function steerToTarget() {
  const h = snake[0];
  const dx = target.x - h.x;
  const dy = target.y - h.y;
  if (!dx && !dy) { target = null; return; }
  const horiz = dx > 0 ? 'right' : 'left';
  const vert = dy > 0 ? 'down' : 'up';
  let options = Math.abs(dx) >= Math.abs(dy) ? [dx && horiz, dy && vert] : [dy && vert, dx && horiz];
  options = options.filter((o) => o && !opposite(o, dir));
  if (!options.length) options = dir === 'left' || dir === 'right' ? ['up', 'down'] : ['left', 'right']; // target is behind: turn
  const next = options.find((o) => !deadly(o)) || options[0];
  if (next !== dir) { dir = next; boardEl.dataset.dir = dir; }
}

function step() {
  if (!queue.length && target) steerToTarget();
  if (queue.length) { dir = queue.shift(); boardEl.dataset.dir = dir; }
  const d = DIRS[dir];
  const head = snake[0];
  const nx = head.x + d.x;
  const ny = head.y + d.y;
  const eating = snack && nx === snack.x && ny === snack.y;
  const bodyCells = eating ? snake : snake.slice(0, -1);
  if (nx < 0 || nx >= COLS || ny < 0 || ny >= g.rows || bodyCells.some((p) => p.x === nx && p.y === ny)) {
    bonk();
    return;
  }
  const old = snake.map((p) => ({ ...p }));
  snake.unshift({ x: nx, y: ny });
  if (!eating) snake.pop();
  prev = old;
  if (eating) { prev.push({ ...old[old.length - 1] }); eat(); }
}

function eat() {
  const golden = snack.golden;
  score += golden ? 5 : 1;
  eaten += 1;
  scoreEl.textContent = String(score);
  replayClass($('#hud .pill'), 'pop');
  const p = toScreen(snack.x, snack.y);
  fx.burst(p.x, p.y, golden ? 44 : 16);
  floatText(p.x, p.y - 22, golden ? '+5 ⭐' : '+1', 'good');
  if (golden) sfx.gold(); else sfx.eat(eaten);
  stepMs = stepOverride ?? Math.max(70, 150 - eaten * 3);
  const next = MILESTONES[milestone];
  if (next && snake.length >= next.len) {
    milestone += 1;
    floatText(innerWidth / 2, innerHeight / 2, next.text, 'good big');
    fx.shower(70);
    sfx.cheer();
  }
  placeSnack();
}

function bonk() {
  dead = true;
  replayClass(boardEl, 'bonk');
  sfx.bonk();
  const best = store.read('best', 0);
  const isNew = score > best;
  if (isNew) store.write('best', score);
  setState('game-over');
  if (isNew && score > 0) setTimeout(() => fx.shower(140), 900);
  overlay.show({
    kind: 'lose',
    emoji: isNew && score > 0 ? '🏆' : '😵',
    title: isNew && score > 0 ? 'New best!' : 'Bonk!',
    text: `${score} point${score === 1 ? '' : 's'} · ${snake.length} long${!isNew && best ? ` · best ${best}` : ''}`,
    button: 'Play again',
    onButton: start,
  });
}

function renderBest() {
  const best = store.read('best', 0);
  $('#best').textContent = best ? `Best: ${best} points` : '';
  $('#hud-best').textContent = best ? `Best ${best}` : 'Touch where to go';
}
function showMenu() { renderBest(); setState('menu'); }

// ---------- drawing ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const GOLD_A = hex('#ffd24d');
const GOLD_B = hex('#fff0a0');
const PEARL = ['#ff8cc8', '#b79bff', '#62cfff', '#5ee8a6', '#ffd36e'].map(hex); // candy rainbow shimmer
const pearlAt = (phase) => { // phase 0..1 around the rainbow
  const f = ((phase % 1) + 1) % 1 * PEARL.length;
  const i = Math.floor(f);
  return mix(PEARL[i], PEARL[(i + 1) % PEARL.length], f - i);
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(x, y, s, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(0, 0, s, 0);
  ctx.quadraticCurveTo(0, 0, 0, s);
  ctx.quadraticCurveTo(0, 0, -s, 0);
  ctx.quadraticCurveTo(0, 0, 0, -s);
  ctx.fill();
  ctx.restore();
}

function draw(t, k, dt) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu' || !snake.length) return;
  const c = g.cell;

  // garden
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  roundRect(g.ox - 5, g.oy - 5, COLS * c + 10, g.rows * c + 10, 20);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  for (let y = 0; y < g.rows; y++) {
    for (let x = (y % 2); x < COLS; x += 2) { roundRect(g.ox + x * c + 1, g.oy + y * c + 1, c - 2, c - 2, 6); ctx.fill(); }
  }

  // snack
  if (snack) {
    const sx = g.ox + (snack.x + 0.5) * c;
    const sy = g.oy + (snack.y + 0.5) * c;
    const bob = reduced ? 1 : 1 + 0.08 * Math.sin(t * 5);
    if (snack.golden) {
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, c);
      glow.addColorStop(0, 'rgba(255,215,90,0.75)');
      glow.addColorStop(1, 'rgba(255,215,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx, sy, c, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = snack.golden && snack.life < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 10)) : 1;
    ctx.font = `${Math.round(c * 0.82 * bob)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000'; // emoji take the fill's transparency, so use a solid one
    ctx.fillText(snack.emoji, sx, sy + c * 0.04);
    ctx.globalAlpha = 1;
  }

  // where the snake is heading (touch target)
  if (target && body.dataset.state === 'playing') {
    const tx = g.ox + (target.x + 0.5) * c;
    const ty = g.oy + (target.y + 0.5) * c;
    const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 6);
    ctx.strokeStyle = `rgba(255,95,158,${0.45 + 0.3 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tx, ty, c * (0.32 + 0.1 * pulse), 0, 6.283); ctx.stroke();
    ctx.fillStyle = 'rgba(255,95,158,0.55)';
    ctx.beginPath(); ctx.arc(tx, ty, c * 0.08, 0, 6.283); ctx.fill();
  }

  // snake (each segment glides from its previous cell to its current one)
  const gold = shine();
  const n = snake.length;
  const pos = (i) => {
    const a = prev[i] || snake[i];
    const b = snake[i];
    return { x: g.ox + (a.x + (b.x - a.x) * k + 0.5) * c, y: g.oy + (a.y + (b.y - a.y) * k + 0.5) * c };
  };
  const pts = Array.from({ length: n }, (_, i) => pos(i));

  { // soft glow along the body: pearly pink-white at first, golden as it grows
    const halo = mix(hex('#ffd6ec'), hex('#ffd25a'), gold);
    ctx.save();
    ctx.strokeStyle = rgb(halo, 0.3 + 0.2 * gold);
    ctx.lineWidth = c * (0.95 + 0.25 * gold);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgb(halo, 0.9);
    ctx.shadowBlur = 10 + 8 * gold;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();
  }

  const colorAt = (i) => {
    const wave = reduced ? i * 0.12 : t * 0.6 - i * 0.12;
    const base = pearlAt(wave); // candy-rainbow ripple down the body
    const shimmer = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 6 - i * 0.6);
    return mix(base, mix(GOLD_A, GOLD_B, shimmer), gold);
  };
  for (let i = n - 1; i >= 0; i--) {
    const p = pts[i];
    const rad = c * (0.44 - 0.12 * (i / n));
    const col = colorAt(i);
    if (i > 0) { // fill the gap to the next segment so the body looks smooth
      const q = pts[i - 1];
      ctx.fillStyle = rgb(col);
      ctx.beginPath(); ctx.arc((p.x + q.x) / 2, (p.y + q.y) / 2, rad, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = rgb(col);
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x - rad * 0.3, p.y - rad * 0.35, rad * 0.35, rad * 0.22, -0.5, 0, 6.283); ctx.fill();
    if (!reduced && Math.sin(t * 3 + i * 1.7) > 0.96) { ctx.fillStyle = '#fff'; star(p.x + rad * 0.25, p.y - rad * 0.2, rad * 0.35, t); } // glint
  }

  // head: face looking where it goes
  const h = pts[0];
  const d = DIRS[dir];
  const px = -d.y;
  const py = d.x;
  const hr = c * 0.5;
  ctx.fillStyle = rgb(colorAt(0));
  ctx.beginPath(); ctx.arc(h.x, h.y, hr, 0, 6.283); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.ellipse(h.x - hr * 0.3, h.y - hr * 0.4, hr * 0.32, hr * 0.2, -0.5, 0, 6.283); ctx.fill();
  // cheeks
  ctx.fillStyle = 'rgba(255,120,170,0.45)';
  for (const sgn of [-1, 1]) {
    ctx.beginPath(); ctx.arc(h.x + px * sgn * c * 0.3 - d.x * c * 0.05, h.y + py * sgn * c * 0.3 - d.y * c * 0.05, c * 0.09, 0, 6.283); ctx.fill();
  }
  // eyes
  const blink = !dead && (t % 3.4) < 0.13;
  for (const sgn of [-1, 1]) {
    const ex = h.x + d.x * c * 0.14 + px * sgn * c * 0.17;
    const ey = h.y + d.y * c * 0.14 + py * sgn * c * 0.17;
    ctx.strokeStyle = '#2b2140';
    ctx.lineWidth = Math.max(1.5, c * 0.06);
    ctx.lineCap = 'round';
    if (dead) {
      const e = c * 0.08;
      ctx.beginPath(); ctx.moveTo(ex - e, ey - e); ctx.lineTo(ex + e, ey + e); ctx.moveTo(ex + e, ey - e); ctx.lineTo(ex - e, ey + e); ctx.stroke();
    } else if (blink) {
      ctx.beginPath(); ctx.moveTo(ex - px * c * 0.08, ey - py * c * 0.08); ctx.lineTo(ex + px * c * 0.08, ey + py * c * 0.08); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex, ey, c * 0.13, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#2b2140';
      ctx.beginPath(); ctx.arc(ex + d.x * c * 0.04, ey + d.y * c * 0.04, c * 0.07, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + d.x * c * 0.02 - c * 0.02, ey + d.y * c * 0.02 - c * 0.03, c * 0.025, 0, 6.283); ctx.fill();
    }
  }
  // a little tongue now and then
  if (!dead && !reduced && (t % 1.8) < 0.25) {
    const tx = h.x + d.x * hr;
    const ty = h.y + d.y * hr;
    ctx.strokeStyle = '#ff5f8a';
    ctx.lineWidth = Math.max(1.5, c * 0.06);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + d.x * c * 0.25, ty + d.y * c * 0.25);
    ctx.lineTo(tx + d.x * c * 0.34 + px * c * 0.07, ty + d.y * c * 0.34 + py * c * 0.07);
    ctx.moveTo(tx + d.x * c * 0.25, ty + d.y * c * 0.25);
    ctx.lineTo(tx + d.x * c * 0.34 - px * c * 0.07, ty + d.y * c * 0.34 - py * c * 0.07);
    ctx.stroke();
  }
  // a crown once it's fully golden
  if (gold >= 1) {
    ctx.font = `${Math.round(c * 0.62)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText('👑', h.x, h.y - c * 0.62 + (reduced ? 0 : Math.sin(t * 4) * 1.5));
  }

  // sparkles twinkling off the body: pastel at first, more and more golden as it grows
  if (!reduced && !dead) {
    sparkleAcc += dt * (9 + gold * 16);
    while (sparkleAcc >= 1) {
      sparkleAcc -= 1;
      const p = pts[Math.floor(Math.random() * n)];
      const life = 0.5 + Math.random() * 0.6;
      sparkles.push({
        x: p.x + (Math.random() - 0.5) * c, y: p.y + (Math.random() - 0.5) * c,
        life, max: life, s: c * (0.1 + Math.random() * 0.16), rot: Math.random() * 6.28,
        col: Math.random() < gold ? (Math.random() < 0.6 ? '#fff6c2' : '#ffd24d') : rgb(pearlAt(Math.random())),
      });
    }
    if (body.dataset.state === 'playing' && Math.random() < dt * 10) { // glitter left behind the tail
      const tail = pts[n - 1];
      sparkles.push({
        x: tail.x + (Math.random() - 0.5) * c * 0.5, y: tail.y + (Math.random() - 0.5) * c * 0.5,
        life: 0.9, max: 0.9, s: c * 0.07, rot: Math.random() * 6.28, col: '#ffffff',
      });
    }
  }
  sparkles = sparkles.filter((s) => (s.life -= dt) > 0);
  for (const s of sparkles) {
    s.y -= 14 * dt;
    s.rot += 2 * dt;
    ctx.globalAlpha = Math.sin(Math.PI * (s.life / s.max));
    ctx.fillStyle = s.col;
    star(s.x, s.y, s.s, s.rot);
  }
  ctx.globalAlpha = 1;
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (body.dataset.state === 'playing') {
    acc += dt * 1000;
    while (acc >= stepMs && body.dataset.state === 'playing') { acc -= stepMs; step(); }
    if (snack && snack.golden && body.dataset.state === 'playing') {
      snack.life -= dt;
      if (snack.life <= 0) placeSnack(true);
    }
  }
  const k = body.dataset.state === 'playing' ? clamp(acc / stepMs, 0, 1) : 1;
  draw(now / 1000, k, dt);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: touch where to go (hold + drag to lead it), keyboard ----------
let touching = false;
function aimAt(e) {
  const r = boardEl.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left - g.ox) / g.cell);
  const y = Math.floor((e.clientY - r.top - g.oy) / g.cell);
  target = { x: clamp(x, 0, COLS - 1), y: clamp(y, 0, g.rows - 1) };
  queue = [];
  boardEl.dataset.target = `${target.x},${target.y}`;
}
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  touching = true;
  aimAt(e);
});
document.addEventListener('pointermove', (e) => { if (touching && body.dataset.state === 'playing') aimAt(e); });
const release = () => { touching = false; };
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
document.addEventListener('keydown', (e) => { if (KEYS[e.key]) { e.preventDefault(); target = null; turn(KEYS[e.key]); } });

$('#start').addEventListener('click', start);
$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); if (body.dataset.state !== 'playing') layout(); });
lockZoom();
mountGameMenu('snack-snake');

layout();
renderMute();
showMenu();
requestAnimationFrame(tick);
