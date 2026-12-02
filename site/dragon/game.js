// Save the Dragon: a chubby pastel dragon sits in the middle of the meadow. Tiny villains
// creep in from every side. Tap where they are and the dragon breathes a fireball that way
// (hold and drag to keep breathing). Every villain that gets through hurts the dragon and
// it turns redder; 5 hits and it faints. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { drawDragon } from '/shared/dragon-art.js';

const VILLAINS = ['👾', '👻', '🦇', '🦂'];
const TOUGH = '😈'; // takes two hits, from wave 3
const BOSS = '👹'; // takes five hits; one arrives at the start of every wave from wave 3
const BOSS_HP = 5;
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
const firstIsBoss = params.get('boss') === '1'; // tests: the first villain is a boss

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('dg.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  puffHit: () => tone(note(14, 392), 0.07, 'triangle', 0.06),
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
let chased = 0; // villains chased away (waves and healing count these; a boss is worth 5 points)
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

// The dragon drawing lives in /shared/dragon-art.js (Dragon Nest uses it too).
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
  chased = 0;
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

function spawn(boss = false) {
  // The first villain always comes straight from the right, so a new game is predictable.
  const angle = firstSpawned ? rand() * Math.PI * 2 : 0;
  if (!firstSpawned && firstIsBoss) boss = true;
  firstSpawned = true;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const toEdgeX = ux > 0 ? (g.w - g.cx) / ux : ux < 0 ? -g.cx / ux : Infinity;
  const toEdgeY = uy > 0 ? (g.h - g.cy) / uy : uy < 0 ? -g.cy / uy : Infinity;
  const dist = Math.min(toEdgeX, toEdgeY) + 22; // just outside the meadow's edge
  const tough = !boss && wave >= 3 && rand() < 0.25;
  const hp = boss ? BOSS_HP : tough ? 2 : 1;
  villains.push({
    x: g.cx + ux * dist,
    y: g.cy + uy * dist,
    emoji: boss ? BOSS : tough ? TOUGH : pick(VILLAINS),
    hp,
    maxHp: hp,
    boss,
    points: boss ? 5 : 1,
    r: boss ? 30 : tough ? 22 : 17,
    speed: (34 + wave * 6) * (boss ? 0.5 : tough ? 0.8 : 1) * (0.85 + rand() * 0.3) * speedMult,
    wob: boss ? 0 : wave >= 2 ? 8 + wave * 3 : 0,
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
  score += v.points;
  chased += 1;
  scoreEl.textContent = String(score);
  const r = boardEl.getBoundingClientRect();
  fx.burst(r.left + v.x, r.top + v.y, v.boss ? 70 : 26);
  floatText(r.left + v.x, r.top + v.y - 18, v.boss ? 'Big one down! +5' : v.emoji === TOUGH ? '+1 💥' : '+1', v.boss ? 'good big' : 'good');
  if (v.boss) sfx.wave(); else sfx.pop(score);
  if (chased % HEAL_EVERY === 0 && health < MAX_HEALTH) {
    health += 1;
    renderHealth();
    floatText(r.left + g.cx, r.top + g.cy - g.R * 1.6, 'Feeling better 💗', 'good');
    sfx.heal();
  }
  const newWave = 1 + Math.floor(chased / PER_WAVE);
  if (newWave > wave) {
    wave = newWave;
    waveEl.textContent = `Wave ${wave}`;
    floatText(innerWidth / 2, innerHeight * 0.35, wave >= 3 ? `Wave ${wave}! A big one is coming 👹` : `Wave ${wave}!`, 'good big');
    sfx.wave();
    if (wave >= 3) spawn(true);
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
        else if (v.boss) { const r = boardEl.getBoundingClientRect(); fx.burst(r.left + v.x, r.top + v.y, 10); sfx.puffHit(); }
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
    if (v.boss) { // five little health dots above the big one
      for (let k = 0; k < v.maxHp; k++) {
        const dx = v.x + (k - (v.maxHp - 1) / 2) * 11;
        const dy = v.y - v.r - 12;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(dx, dy, 5, 0, 6.283); ctx.fill();
        ctx.fillStyle = k < v.hp ? '#ff5a8a' : 'rgba(43,33,64,0.15)';
        ctx.beginPath(); ctx.arc(dx, dy, 3.6, 0, 6.283); ctx.fill();
      }
    }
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
