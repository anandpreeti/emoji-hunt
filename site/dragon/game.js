// Save the Dragon: a chubby pastel dragon sits in the middle of the meadow. Tiny villains
// creep in from every side. Tap where they are and the dragon breathes a fireball that way
// (hold and drag to keep breathing). Every villain that gets through hurts the dragon and
// it turns redder; 5 hits and it faints. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';

const VILLAINS = ['👾', '👻', '🦇', '🦂'];
const TOUGH = '😈'; // takes two hits, from wave 3
const MAX_HEALTH = 5;
const HEAL_EVERY = 15;
const PER_WAVE = 10;

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#meadow');
const ctx = canvas.getContext('2d');
const healthEl = $('#health');
const scoreEl = $('#score');
const waveEl = $('#wave');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedMult = Math.max(0.1, Number(params.get('speed')) || 1); // tests: ?speed=6

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('dg.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  fire: () => { tone(300, 0.12, 'sawtooth', 0.03); tone(note(7, 392), 0.1, 'triangle', 0.05, 0.02); },
  pop: (n) => [0, 7].forEach((s, i) => tone(note(s + (n % 5) * 2), 0.14, 'triangle', 0.1, i * 0.05)),
  ouch: () => { tone(260, 0.18, 'square', 0.04); tone(180, 0.3, 'sine', 0.1, 0.06); },
  heal: () => [0, 4, 7, 12].forEach((s, i) => tone(note(s + 5), 0.2, 'sine', 0.09, i * 0.06)),
  wave: () => [0, 7, 12].forEach((s, i) => tone(note(s), 0.22, 'triangle', 0.09, i * 0.08)),
  faint: () => [7, 4, 0, -5, -12].forEach((s, i) => tone(note(s, 392), 0.32, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffb347', '#ff7fb8', '#ffe066', '#c9b6ff', '#ffffff'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, cx: 0, cy: 0, R: 50 };
let villains = [];
let fireballs = [];
let embers = [];
let health = MAX_HEALTH;
let score = 0;
let wave = 1;
let spawnIn = 0;
let firstSpawned = false;
let cooldown = 0;
let aim = 0; // radians, where the dragon is facing
let breathe = 0; // seconds left of the open-mouth pose
let hurtFlash = 0;
let fingerDown = false;
let finger = null;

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
  g.cx = r.width / 2;
  g.cy = r.height / 2;
  g.R = clamp(Math.min(r.width, r.height) * 0.12, 36, 60);
}

// ---------- the dragon (drawn facing right, mirrored when aiming left) ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const LILAC = hex('#c7b2ff');
const ANGRY_RED = hex('#ff5a6e');
const WING = hex('#ffc2e0');

function ellipse(c2, x, y, rx, ry, rot = 0) { c2.beginPath(); c2.ellipse(x, y, rx, ry, rot, 0, 6.283); c2.fill(); }

function drawDragon(c2, x, y, R, { angle = 0, t = 0, hurt = 0, open = false, fainted = false, flash = 0 }) {
  const face = Math.cos(angle) < 0 ? -1 : 1;
  const tilt = clamp(Math.sin(angle) * face, -0.6, 0.6) * 0.45; // head tips toward the aim
  const skin = mix(LILAC, ANGRY_RED, clamp(hurt + flash * 0.6, 0, 1)); // redder as it gets hurt, flashes on a hit
  const skinDark = mix(skin, [90, 60, 140], 0.18);
  const belly = mix(hex('#fff0f7'), hex('#ffd0d6'), hurt);
  const bob = reduced || fainted ? 0 : Math.sin(t * 2.4) * R * 0.04;
  c2.save();
  c2.translate(x, y + bob + (fainted ? R * 0.15 : 0));
  c2.scale(face, 1);
  if (fainted) c2.rotate(-0.25);

  // tail with a heart tip
  c2.strokeStyle = rgb(skinDark);
  c2.lineWidth = R * 0.28;
  c2.lineCap = 'round';
  c2.beginPath();
  c2.moveTo(-R * 0.6, R * 0.45);
  const sway = reduced ? 0 : Math.sin(t * 3) * R * 0.12;
  c2.quadraticCurveTo(-R * 1.45, R * 0.55, -R * 1.35, -R * 0.1 + sway);
  c2.stroke();
  c2.fillStyle = '#ff8cc0';
  c2.save();
  c2.translate(-R * 1.35, -R * 0.22 + sway);
  c2.rotate(-0.3);
  c2.beginPath();
  const hs = R * 0.2;
  c2.moveTo(0, hs * 0.9);
  c2.bezierCurveTo(-hs * 1.4, -hs * 0.2, -hs * 0.5, -hs * 1.2, 0, -hs * 0.4);
  c2.bezierCurveTo(hs * 0.5, -hs * 1.2, hs * 1.4, -hs * 0.2, 0, hs * 0.9);
  c2.fill();
  c2.restore();

  // wings
  const flap = reduced || fainted ? 0 : Math.sin(t * 7) * 0.28;
  c2.fillStyle = rgb(WING);
  for (const [ox, sc] of [[-R * 0.35, 1], [-R * 0.1, 0.85]]) {
    c2.save();
    c2.translate(ox, -R * 0.45);
    c2.rotate(-0.7 + flap * sc);
    c2.beginPath();
    c2.moveTo(0, 0);
    c2.quadraticCurveTo(-R * 0.2, -R * 1.0 * sc, -R * 0.85 * sc, -R * 0.7 * sc);
    c2.quadraticCurveTo(-R * 0.6 * sc, -R * 0.35 * sc, -R * 0.75 * sc, -R * 0.05);
    c2.quadraticCurveTo(-R * 0.35 * sc, -R * 0.1, 0, 0);
    c2.fill();
    c2.restore();
  }

  // feet + body + belly
  c2.fillStyle = rgb(skinDark);
  ellipse(c2, -R * 0.4, R * 0.88, R * 0.26, R * 0.16);
  ellipse(c2, R * 0.3, R * 0.9, R * 0.26, R * 0.16);
  c2.fillStyle = rgb(skin);
  ellipse(c2, 0, R * 0.25, R * 0.82, R * 0.75);
  c2.fillStyle = rgb(belly);
  ellipse(c2, R * 0.15, R * 0.38, R * 0.48, R * 0.5);
  c2.fillStyle = 'rgba(255,255,255,0.35)';
  ellipse(c2, -R * 0.3, -R * 0.1, R * 0.22, R * 0.13, -0.6);

  // head
  c2.save();
  c2.translate(R * 0.5, -R * 0.55);
  c2.rotate(tilt);
  // spikes along the back of the head
  c2.fillStyle = '#ffd36e';
  for (let i = 0; i < 3; i++) {
    c2.beginPath();
    const a = -2.2 - i * 0.45;
    const bx = Math.cos(a) * R * 0.6;
    const by = Math.sin(a) * R * 0.55;
    c2.moveTo(bx - R * 0.1, by + R * 0.05);
    c2.lineTo(bx * 1.35, by * 1.35);
    c2.lineTo(bx + R * 0.1, by + R * 0.08);
    c2.fill();
  }
  c2.fillStyle = rgb(skin);
  ellipse(c2, 0, 0, R * 0.62, R * 0.56);
  ellipse(c2, R * 0.45, R * 0.12, R * 0.38, R * 0.3); // snout
  // horns
  c2.fillStyle = '#ffe89a';
  for (const hx of [-R * 0.2, R * 0.12]) {
    c2.beginPath();
    c2.moveTo(hx - R * 0.1, -R * 0.42);
    c2.quadraticCurveTo(hx - R * 0.05, -R * 0.85, hx + R * 0.08, -R * 0.78);
    c2.quadraticCurveTo(hx + R * 0.04, -R * 0.55, hx + R * 0.1, -R * 0.4);
    c2.fill();
  }
  // nostrils
  c2.fillStyle = rgb(skinDark);
  ellipse(c2, R * 0.66, R * 0.02, R * 0.04, R * 0.03);
  ellipse(c2, R * 0.52, R * 0.0, R * 0.04, R * 0.03);
  // cheek
  c2.fillStyle = `rgba(255,110,160,${0.45 + 0.35 * hurt})`;
  ellipse(c2, R * 0.1, R * 0.25, R * 0.13, R * 0.08);
  // eye
  const ex = R * 0.08;
  const ey = -R * 0.1;
  if (fainted) {
    c2.strokeStyle = '#2b2140';
    c2.lineWidth = R * 0.06;
    const e = R * 0.1;
    c2.beginPath(); c2.moveTo(ex - e, ey - e); c2.lineTo(ex + e, ey + e); c2.moveTo(ex + e, ey - e); c2.lineTo(ex - e, ey + e); c2.stroke();
  } else {
    const blink = !reduced && (t % 3.7) < 0.12;
    if (blink) {
      c2.strokeStyle = '#2b2140';
      c2.lineWidth = R * 0.05;
      c2.beginPath(); c2.moveTo(ex - R * 0.12, ey); c2.quadraticCurveTo(ex, ey + R * 0.07, ex + R * 0.12, ey); c2.stroke();
    } else {
      c2.fillStyle = '#2b2140';
      ellipse(c2, ex, ey, R * 0.15, R * 0.18);
      c2.fillStyle = '#fff';
      ellipse(c2, ex + R * 0.05, ey - R * 0.07, R * 0.06, R * 0.06);
      ellipse(c2, ex - R * 0.05, ey + R * 0.06, R * 0.025, R * 0.025);
    }
    if (hurt > 0.5) { // worried brow + a sweat drop when badly hurt
      c2.strokeStyle = '#2b2140';
      c2.lineWidth = R * 0.04;
      c2.beginPath(); c2.moveTo(ex - R * 0.14, ey - R * 0.3); c2.lineTo(ex + R * 0.12, ey - R * 0.24); c2.stroke();
      c2.fillStyle = '#7fd0ff';
      c2.beginPath();
      c2.moveTo(-R * 0.38, -R * 0.3);
      c2.quadraticCurveTo(-R * 0.48, -R * 0.12, -R * 0.38, -R * 0.08);
      c2.quadraticCurveTo(-R * 0.28, -R * 0.12, -R * 0.38, -R * 0.3);
      c2.fill();
    }
  }
  // mouth
  c2.fillStyle = '#b0436b';
  if (open) ellipse(c2, R * 0.72, R * 0.28, R * 0.14, R * 0.1);
  else {
    c2.strokeStyle = '#6a3a5a';
    c2.lineWidth = R * 0.04;
    c2.beginPath(); c2.moveTo(R * 0.5, R * 0.3); c2.quadraticCurveTo(R * 0.62, R * 0.38, R * 0.74, R * 0.3); c2.stroke();
  }
  c2.restore(); // head

  c2.restore();
}
// Where the fire comes out, in board coordinates.
function mouth() {
  const face = Math.cos(aim) < 0 ? -1 : 1;
  return { x: g.cx + face * g.R * 1.2, y: g.cy - g.R * 0.3 };
}

// ---------- game flow ----------
const hurtLevel = () => 1 - health / MAX_HEALTH;
function renderHealth(hit = false) {
  healthEl.dataset.health = String(health);
  healthEl.textContent = '💗'.repeat(health) + '🤍'.repeat(MAX_HEALTH - health);
  if (hit) replayClass(healthEl, 'hurt');
}

function start() {
  sound.unlock();
  layout();
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 15485863) : Math.random;
  villains = [];
  fireballs = [];
  embers = [];
  health = MAX_HEALTH;
  score = 0;
  wave = 1;
  spawnIn = 0.8 / speedMult;
  firstSpawned = false;
  cooldown = 0;
  aim = 0;
  breathe = 0;
  hurtFlash = 0;
  scoreEl.textContent = '0';
  waveEl.textContent = 'Wave 1';
  renderHealth();
  setState('playing');
}

function spawn() {
  // The first villain always comes straight from the right, so a new game is predictable.
  const angle = firstSpawned ? rand() * Math.PI * 2 : 0;
  firstSpawned = true;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const toEdgeX = ux > 0 ? (g.w - g.cx) / ux : ux < 0 ? -g.cx / ux : Infinity;
  const toEdgeY = uy > 0 ? (g.h - g.cy) / uy : uy < 0 ? -g.cy / uy : Infinity;
  const dist = Math.min(toEdgeX, toEdgeY) + 22; // just outside the meadow's edge
  const tough = wave >= 3 && rand() < 0.25;
  villains.push({
    x: g.cx + ux * dist,
    y: g.cy + uy * dist,
    emoji: tough ? TOUGH : pick(VILLAINS),
    hp: tough ? 2 : 1,
    r: tough ? 22 : 17,
    speed: (34 + wave * 6) * (tough ? 0.8 : 1) * (0.85 + rand() * 0.3) * speedMult,
    wob: wave >= 2 ? 8 + wave * 3 : 0,
    phase: rand() * 6.28,
    hitFlash: 0,
  });
}

function breatheAt(px, py) {
  if (cooldown > 0) return;
  cooldown = 0.22;
  const m0 = { x: g.cx, y: g.cy - g.R * 0.3 };
  aim = Math.atan2(py - m0.y, px - m0.x);
  const m = mouth();
  const a = Math.atan2(py - m.y, px - m.x);
  fireballs.push({ x: m.x, y: m.y, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, r: 15 });
  breathe = 0.25;
  sfx.fire();
}

function defeat(v) {
  score += 1;
  scoreEl.textContent = String(score);
  const r = boardEl.getBoundingClientRect();
  fx.burst(r.left + v.x, r.top + v.y, 26);
  floatText(r.left + v.x, r.top + v.y - 18, v.emoji === TOUGH ? '+1 💥' : '+1', 'good');
  sfx.pop(score);
  if (score % HEAL_EVERY === 0 && health < MAX_HEALTH) {
    health += 1;
    renderHealth();
    floatText(r.left + g.cx, r.top + g.cy - g.R * 1.6, 'Feeling better 💗', 'good');
    sfx.heal();
  }
  const newWave = 1 + Math.floor(score / PER_WAVE);
  if (newWave > wave) {
    wave = newWave;
    waveEl.textContent = `Wave ${wave}`;
    floatText(innerWidth / 2, innerHeight * 0.35, `Wave ${wave}!`, 'good big');
    sfx.wave();
  }
}

function attack(v) {
  health -= 1;
  hurtFlash = 1;
  renderHealth(true);
  replayClass(boardEl, 'ouch');
  const r = boardEl.getBoundingClientRect();
  floatText(r.left + v.x, r.top + v.y - 10, 'Ouch! 💔', 'bad');
  sfx.ouch();
  if (health <= 0) faint();
}

function faint() {
  health = 0;
  renderHealth();
  sfx.faint();
  const best = store.read('best', 0);
  const isNew = score > best;
  if (isNew) store.write('best', score);
  setState('game-over');
  if (isNew && score > 0) setTimeout(() => fx.shower(140), 900);
  overlay.show({
    kind: 'lose',
    emoji: isNew && score > 0 ? '🏆' : '😵',
    title: isNew && score > 0 ? 'New best!' : 'The dragon fainted!',
    text: `You chased away ${score} villain${score === 1 ? '' : 's'} · wave ${wave}${!isNew && best ? ` · best ${best}` : ''}`,
    button: 'Save it again',
    onButton: start,
  });
}

function update(dt, t) {
  cooldown = Math.max(0, cooldown - dt);
  breathe = Math.max(0, breathe - dt);
  hurtFlash = Math.max(0, hurtFlash - dt * 2.5);
  if (fingerDown && finger) breatheAt(finger.x, finger.y);

  spawnIn -= dt;
  if (spawnIn <= 0) {
    spawn();
    spawnIn = Math.max(0.45, 1.9 - (wave - 1) * 0.13) / speedMult;
  }

  for (const v of villains) {
    const dx = g.cx - v.x;
    const dy = g.cy - v.y;
    const d = Math.hypot(dx, dy) || 1;
    const side = Math.sin(t * 3 + v.phase) * v.wob;
    v.x += (dx / d) * v.speed * dt + (-dy / d) * side * dt;
    v.y += (dy / d) * v.speed * dt + (dx / d) * side * dt;
    v.hitFlash = Math.max(0, v.hitFlash - dt * 4);
    if (d < g.R * 0.85 + v.r) { v.gone = true; attack(v); if (body.dataset.state !== 'playing') return; }
  }

  for (const f of fireballs) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (!reduced && Math.random() < 0.9) {
      embers.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.35, max: 0.35, s: 4 + Math.random() * 5 });
    }
    for (const v of villains) {
      if (v.gone || f.gone) continue;
      if (Math.hypot(v.x - f.x, v.y - f.y) < v.r + f.r) {
        f.gone = true;
        v.hp -= 1;
        v.hitFlash = 1;
        if (v.hp <= 0) { v.gone = true; defeat(v); }
      }
    }
    if (f.x < -40 || f.y < -40 || f.x > g.w + 40 || f.y > g.h + 40) f.gone = true;
  }
  villains = villains.filter((v) => !v.gone);
  fireballs = fireballs.filter((f) => !f.gone);
}

function draw(t, dt) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;

  // soft meadow circle under the dragon
  const glow = ctx.createRadialGradient(g.cx, g.cy + g.R * 0.9, 0, g.cx, g.cy + g.R * 0.9, g.R * 2.4);
  glow.addColorStop(0, 'rgba(255,255,255,0.7)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.ellipse(g.cx, g.cy + g.R * 0.95, g.R * 2.4, g.R * 0.7, 0, 0, 6.283); ctx.fill();

  drawDragon(ctx, g.cx, g.cy, g.R, {
    angle: aim, t, hurt: hurtLevel(), open: breathe > 0,
    fainted: body.dataset.state === 'game-over', flash: hurtFlash,
  });

  // villains
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const v of villains) {
    const wiggle = reduced ? 0 : Math.sin(t * 8 + v.phase) * 0.15;
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(wiggle);
    ctx.fillStyle = 'rgba(80,40,110,0.18)';
    ctx.beginPath(); ctx.ellipse(0, v.r * 0.95, v.r * 0.7, v.r * 0.22, 0, 0, 6.283); ctx.fill();
    ctx.font = `${Math.round(v.r * 1.8)}px serif`;
    ctx.fillStyle = '#000'; // emoji take the fill's transparency, so use a solid one
    ctx.globalAlpha = v.hitFlash > 0 ? 0.5 + 0.5 * Math.cos(v.hitFlash * 20) : 1;
    ctx.fillText(v.emoji, 0, 0);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // embers + fireballs
  embers = embers.filter((e) => (e.life -= dt) > 0);
  for (const e of embers) {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    ctx.globalAlpha = e.life / e.max;
    ctx.fillStyle = Math.random() < 0.5 ? '#ffb347' : '#ff7fb8';
    ctx.beginPath(); ctx.arc(e.x, e.y, e.s * (e.life / e.max), 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of fireballs) {
    const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.6);
    gr.addColorStop(0, '#fffbe0');
    gr.addColorStop(0.35, '#ffd36e');
    gr.addColorStop(0.7, '#ff8c5a');
    gr.addColorStop(1, 'rgba(255,127,184,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.6, 0, 6.283); ctx.fill();
  }
}

// ---------- menu ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 220 * d;
  hero.height = 190 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, 220, 190);
  drawDragon(hctx, 118, 112, 46, { angle: 0, t, open: (t % 2.6) < 0.35 });
  if ((t % 2.6) < 0.35 && !reduced) { // a little puff of fire on the menu
    const k = (t % 2.6) / 0.35;
    const gr = hctx.createRadialGradient(190 + k * 14, 92, 0, 190 + k * 14, 92, 16);
    gr.addColorStop(0, '#fffbe0');
    gr.addColorStop(0.5, '#ffb347');
    gr.addColorStop(1, 'rgba(255,127,184,0)');
    hctx.fillStyle = gr;
    hctx.beginPath(); hctx.arc(190 + k * 14, 92, 16, 0, 6.283); hctx.fill();
  }
}
function renderBest() {
  const best = store.read('best', 0);
  $('#best').textContent = best ? `Best: ${best} villains chased away` : '';
}
function showMenu() { renderBest(); setState('menu'); }

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (body.dataset.state === 'playing') update(dt, t);
  draw(t, dt);
  if (body.dataset.state === 'menu') drawHero(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap / hold where to breathe fire ----------
const toBoard = (e) => {
  const r = boardEl.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  fingerDown = true;
  finger = toBoard(e);
  breatheAt(finger.x, finger.y);
});
document.addEventListener('pointermove', (e) => { if (fingerDown) finger = toBoard(e); });
const release = () => { fingerDown = false; };
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);

$('#start').addEventListener('click', start);
$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); layout(); });
lockZoom();
mountGameMenu('dragon');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
