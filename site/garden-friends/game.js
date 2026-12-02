// Garden Friends: a 3×3 garden of soil patches. Tap a patch to plant a seed; it grows on its own
// (seed → sprout → bud → flower). Water thirsty plants 💧, shoo the bugs 🐛, and tap a bloomed
// flower to pick it into your bouquet. Butterflies and bees visit blooming flowers (+2s each).
// Pick enough flowers before the sun sets. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText, flyTo,
  createOverlay, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import {
  KINDS, KIND_EMOJI, PALETTES, drawPlant, drawSoil, drawSun, drawCloud, drawFence,
  drawBubble, drawCan, drawBouquet, mix, heart, plantTop,
} from '/garden-friends/art.js';

const LEVELS = 5;
const FRIEND_BONUS = 2; // seconds of daylight a visiting butterfly or bee brings
const LEVEL_CFG = [
  // goal, seconds, seconds per growth stage, thirst every, droop after, wilt after, pest every
  { goal: 5, time: 60, stage: 3, thirst: 10, droop: 6, wilt: 7, pest: 12 },
  { goal: 7, time: 65, stage: 3, thirst: 8.5, droop: 5, wilt: 6, pest: 9.5 },
  { goal: 9, time: 70, stage: 3, thirst: 7, droop: 4.5, wilt: 5.5, pest: 7.5 },
  { goal: 11, time: 75, stage: 3, thirst: 6, droop: 4, wilt: 5, pest: 6 },
  { goal: 13, time: 80, stage: 3, thirst: 5, droop: 3.5, wilt: 4.5, pest: 5 },
];

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#garden');
const ctx = canvas.getContext('2d');
const hudEl = $('#hud');
const timebar = $('#timebar');
const bouquetEl = $('#bouquet');
const bouquetBox = $('#bouquet-box');
const goalEl = $('#goal');
const levelEl = $('#level');
const muteBtn = $('#mute');

// ---------- URL params (tests + previews) ----------
const params = new URLSearchParams(location.search);
const num = (k) => (params.has(k) && params.get(k) !== '' && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : null);
const seedParam = num('seed');
const growMult = Math.max(0.01, num('grow') ?? 1); // ?grow=20 → flowers bloom 20× faster
const timeOverride = num('time'); // ?time=<s> seconds until sunset
const goalOverride = num('goal'); // ?goal=<n> flowers needed
const calm = params.get('calm') === '1'; // no thirst and no pests…
const thirstOverride = num('thirst'); // …unless ?thirst=<s> (seconds until a plant gets thirsty)
const pestOverride = num('pest'); // …or ?pest=<s> (seconds between bugs)

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('gf.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  plant: () => { tone(note(0, 392), 0.08, 'sine', 0.1); tone(note(7, 392), 0.1, 'sine', 0.08, 0.05); },
  water: () => [12, 9, 7, 4].forEach((s, i) => tone(note(s, 659), 0.07, 'sine', 0.07, i * 0.045)),
  thirsty: () => tone(note(9, 880), 0.09, 'sine', 0.035),
  shoo: () => { tone(300, 0.06, 'triangle', 0.05); tone(520, 0.1, 'triangle', 0.05, 0.05); },
  bloom: () => [0, 4, 7, 11].forEach((s, i) => tone(note(s + 7), 0.16, 'triangle', 0.07, i * 0.05)),
  pick: (n) => [0, 7, 12].forEach((s, i) => tone(note(s + (n % 5) * 2), 0.14, 'triangle', 0.09, i * 0.05)),
  friend: () => [16, 19].forEach((s, i) => tone(note(s), 0.1, 'sine', 0.05, i * 0.07)),
  wilt: () => [4, 0, -3].forEach((s, i) => tone(note(s, 392), 0.2, 'sine', 0.08, i * 0.1)),
  nudge: () => tone(note(2, 523), 0.05, 'sine', 0.04),
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.3, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffa6cc', '#cdb0ff', '#ffe06b', '#9fe8b0', '#9fd8ff', '#ffffff'], reduced });
const overlay = createOverlay();

// ---------- geometry (board-local px) ----------
const geo = { w: 0, h: 0, horizon: 0, top: 0, gx: 0, gy: 0, cell: 100 };
let decor = []; // grass tufts + tiny meadow flowers, fixed per layout

function layout() {
  const r = boardEl.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = r.width * d;
  canvas.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  geo.w = r.width;
  geo.h = r.height;
  geo.top = hudEl.offsetTop + hudEl.offsetHeight; // the HUD floats over the sky
  const safeB = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-b')) || 0;
  const bottom = r.height - Math.max(safeB, 0) - 18;
  geo.horizon = geo.top + clamp(r.height * 0.2, 120, 200);
  const avail = bottom - (geo.horizon + 18);
  geo.cell = Math.floor(Math.min((r.width - 20) / 3, avail / 3, 150));
  geo.gx = Math.round((r.width - geo.cell * 3) / 2);
  geo.gy = Math.round(geo.horizon + 18 + (avail - geo.cell * 3) * 0.42);
  boardEl.dataset.grid = `${Math.round(r.left + geo.gx)},${Math.round(r.top + geo.gy)},${geo.cell}`;
  const dr = mulberry32(77);
  decor = [];
  for (let i = 0; i < 70; i++) {
    const x = dr() * geo.w;
    const y = geo.horizon + 6 + dr() * (geo.h - geo.horizon);
    // keep decor off the patches' soil
    const cx = (x - geo.gx) / geo.cell;
    const cy = (y - geo.gy) / geo.cell;
    const inCell = cx > 0 && cx < 3 && cy > 0 && cy < 3 && Math.abs((cx % 1) - 0.5) < 0.46 && Math.abs((cy % 1) - 0.68) < 0.3;
    if (inCell) continue;
    decor.push({ x, y, kind: dr() < 0.72 ? 'tuft' : 'dot', c: pick(['#ffffff', '#ffd3e6', '#fff1a8', '#d9ccff'], dr), s: 0.7 + dr() * 0.6 });
  }
}

const patchCentre = (i) => ({
  x: geo.gx + (i % 3 + 0.5) * geo.cell,
  y: geo.gy + Math.floor(i / 3) * geo.cell + geo.cell * 0.7, // soil centre / plant base
});
const toScreen = (x, y) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + x, y: r.top + y }; };

// ---------- state ----------
let level = 1;
let cfg = LEVEL_CFG[0];
let goal = 5;
let total = 60;
let left = 60;
let picked = 0;
let pickedFlowers = [];
let patches = [];
let friends = [];
let flyers = []; // shooed bugs flying off
let pestIn = 0;
let watered = 0;
let shooed = 0;
let lastPatches = '';

const thirstOn = () => thirstOverride !== null || !calm;
const pestOn = () => pestOverride !== null || !calm;
const pestEvery = () => pestOverride ?? cfg.pest;
// ?thirst=<s> sets when a new plant first gets thirsty; later thirst follows the level's rhythm
const nextThirst = (first = false) => (first && thirstOverride !== null ? thirstOverride : cfg.thirst * (0.55 + rand() * 0.9));

const emptyPatch = () => ({ kind: null, g: 0, thirst: 0, thirstIn: 0, pest: null, wilted: false, droop: 0, pop: 0, wiggle: 0, splash: 0, phase: 0, side: 1, col: 0, wet: 0 });

const setState = (s) => {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
};

// ---------- progress + menu ----------
const starMap = () => store.read('stars', {});
const unlocked = () => clamp(store.read('cleared', 0) + 1, 1, LEVELS);

function renderMenu() {
  const stars = starMap();
  const open = unlocked();
  const box = $('#levels');
  box.replaceChildren();
  for (let n = 1; n <= LEVELS; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lvl';
    b.dataset.level = String(n);
    const got = stars[n] || 0;
    if (n > open) {
      b.disabled = true;
      b.innerHTML = '<b>🔒</b><small>&nbsp;</small>';
    } else {
      const label = document.createElement('b');
      label.textContent = String(n);
      const s = document.createElement('small');
      s.innerHTML = '★'.repeat(got) + `<span class="off">${'★'.repeat(3 - got)}</span>`;
      b.append(label, s);
      if (n === open && !got) b.classList.add('next');
      b.addEventListener('click', () => startLevel(n));
    }
    box.append(b);
  }
  const sum = Object.values(stars).reduce((a, c) => a + c, 0);
  $('#total').textContent = sum ? `★ ${sum} / ${LEVELS * 3}` : 'Start with level 1 🌱';
}
function showMenu() { renderMenu(); setState('menu'); }

// ---------- level flow ----------
function patchWord(p) {
  if (!p.kind) return 'empty';
  if (p.wilted) return 'wilted';
  if (p.pest) return 'pest';
  if (p.thirst > 0) return p.thirst > cfg.droop ? 'droopy' : 'thirsty';
  return ['seed', 'sprout', 'bud', 'bloom'][Math.min(3, Math.floor(p.g))];
}

function renderHud() {
  bouquetEl.textContent = String(picked);
  goalEl.textContent = String(goal);
  boardEl.dataset.watered = String(watered);
  boardEl.dataset.shooed = String(shooed);
  boardEl.dataset.friends = String(friends.filter((f) => f.mode !== 'out').length);
}

function syncHooks() {
  const s = patches.map(patchWord).join(',');
  if (s !== lastPatches) { boardEl.dataset.patches = s; lastPatches = s; }
  boardEl.dataset.time = String(Math.max(0, Math.ceil(left)));
  timebar.style.transform = `scaleX(${clamp(left / total, 0, 1)})`;
  hudEl.classList.toggle('low', left < 8 && body.dataset.state === 'playing');
}

function startLevel(n) {
  sound.unlock();
  layout();
  level = n;
  cfg = LEVEL_CFG[n - 1];
  rand = seedParam !== null ? mulberry32(seedParam * 7919 + n) : Math.random;
  goal = goalOverride ?? cfg.goal;
  total = timeOverride ?? cfg.time;
  left = total;
  picked = 0;
  pickedFlowers = [];
  patches = Array.from({ length: 9 }, emptyPatch);
  friends = [];
  flyers = [];
  watered = 0;
  shooed = 0;
  lastPatches = '';
  pestIn = pestEvery() * (pestOverride !== null ? 1 : 0.8 + rand() * 0.4);
  levelEl.textContent = `Level ${n}`;
  renderHud();
  syncHooks();
  setState('playing');
}

let lastKind = null;
function plant(i, again = false) {
  const p = patches[i];
  const kind = pick(KINDS.filter((k) => k !== lastKind)); // a mix of flowers, never two alike in a row
  lastKind = kind;
  Object.assign(p, emptyPatch(), {
    kind, col: Math.floor(rand() * PALETTES[kind].length), phase: rand() * 6.28, side: rand() < 0.5 ? -1 : 1,
    thirstIn: nextThirst(true), pop: 1,
  });
  const c = patchCentre(i);
  const s = toScreen(c.x, c.y);
  fx.burst(s.x, s.y, 8);
  if (again) floatText(s.x, s.y - geo.cell * 0.35, 'Fresh seed 🌱', 'good');
  sfx.plant();
}

function water(i) {
  const p = patches[i];
  p.thirst = 0;
  p.thirstIn = nextThirst();
  p.splash = 1;
  p.wet = 1;
  watered += 1;
  const c = patchCentre(i);
  const s = toScreen(c.x, c.y);
  floatText(s.x, s.y - geo.cell * 0.55, pick(['Slurp! 💧', 'Ahh! 💧', 'Thank you!'], Math.random), 'good');
  sfx.water();
  renderHud();
}

function shoo(i) {
  const p = patches[i];
  const c = patchCentre(i);
  flyers.push({ emoji: '🐛', x: c.x + p.pest.x * geo.cell, y: c.y + p.pest.y * geo.cell, vx: (rand() < 0.5 ? -1 : 1) * 160, vy: -260, rot: 0, life: 1.2 });
  p.pest = null;
  shooed += 1;
  const s = toScreen(c.x, c.y);
  floatText(s.x, s.y - geo.cell * 0.5, 'Shoo! 🐛', 'good');
  sfx.shoo();
  renderHud();
}

function bloom(i) {
  const p = patches[i];
  p.g = 3;
  p.pop = 1;
  p.thirst = 0;
  p.pest = null;
  const c = patchCentre(i);
  const s = toScreen(c.x, c.y - geo.cell * 0.4);
  fx.burst(s.x, s.y, 16);
  sfx.bloom();
  // a friend comes to visit
  const fromLeft = rand() < 0.5;
  friends.push({
    emoji: rand() < 0.55 ? '🦋' : '🐝', patch: i, mode: 'in',
    x: fromLeft ? -30 : geo.w + 30, y: geo.horizon - 30 + rand() * 120,
    phase: rand() * 6.28, delay: 0.3 + rand() * 0.8, dir: fromLeft ? 1 : -1,
  });
  renderHud();
}

function pickFlower(i) {
  const p = patches[i];
  picked += 1;
  pickedFlowers.push({ kind: p.kind, col: p.col });
  const c = patchCentre(i);
  const s = toScreen(c.x, c.y - geo.cell * 0.45);
  flyTo(s.x, s.y, KIND_EMOJI[p.kind], bouquetBox, 44);
  fx.burst(s.x, s.y, 22);
  floatText(s.x, s.y - 24, pick(['Picked! ', 'Lovely! ', 'So pretty! '], Math.random) + KIND_EMOJI[p.kind], 'good');
  sfx.pick(picked);
  for (const f of friends) if (f.patch === i) f.mode = 'out';
  patches[i] = emptyPatch();
  renderHud();
  if (picked >= goal) levelComplete();
}

function tapPatch(i) {
  const p = patches[i];
  if (!p.kind) plant(i);
  else if (p.wilted) plant(i, true);
  else if (p.pest) shoo(i);
  else if (p.thirst > 0) water(i);
  else if (p.g >= 3) pickFlower(i);
  else { p.wiggle = 1; sfx.nudge(); }
  if (body.dataset.state === 'playing') syncHooks();
}

function levelComplete() {
  const frac = left / total;
  const stars = frac > 0.5 ? 3 : frac > 0.25 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  if (level > store.read('cleared', 0)) store.write('cleared', level);
  setState('level-complete');
  sfx.win();
  setTimeout(() => fx.shower(170), 300);
  const lastLevel = level === LEVELS;
  const n = level;
  overlay.show({
    kind: 'win',
    emoji: '💐',
    title: lastLevel ? 'The garden is in full bloom!' : 'What a bouquet!',
    stars,
    text: lastLevel
      ? 'Every patch blossomed. Your garden friends say thank you 🦋🐝'
      : `${picked} flowers picked · level ${n} done${prev && stars > prev ? ' · new best!' : ''}`,
    button: lastLevel ? 'Back to the levels' : 'Next level',
    onButton: lastLevel ? showMenu : () => startLevel(n + 1),
  });
}

function levelFailed() {
  left = 0;
  setState('level-failed');
  sfx.lose();
  const n = level;
  overlay.show({
    kind: 'lose',
    emoji: '🌙',
    title: 'The sun has set',
    text: `${picked} of ${goal} flowers picked. Try again tomorrow morning?`,
    button: 'Try again',
    onButton: () => startLevel(n),
  });
}

// ---------- update ----------
function update(dt) {
  left -= dt;
  if (left <= 0) { levelFailed(); return; }

  if (pestOn()) {
    pestIn -= dt;
    if (pestIn <= 0) {
      pestIn = pestOverride !== null ? pestOverride : pestEvery() * (0.6 + rand() * 0.8);
      const open = patches.map((p, i) => i).filter((i) => { const p = patches[i]; return p.kind && !p.wilted && !p.pest && p.g < 3; });
      if (open.length) {
        const i = pick(open);
        patches[i].pest = { x: (rand() < 0.5 ? -1 : 1) * 0.08, y: -0.12 - rand() * 0.12, phase: rand() * 6.28 };
      }
    }
  }

  patches.forEach((p, i) => {
    p.pop = Math.max(0, p.pop - dt * 2.2);
    p.wiggle = Math.max(0, p.wiggle - dt * 3);
    p.splash = Math.max(0, p.splash - dt * 1.3);
    p.wet = Math.max(0, p.wet - dt * 0.25);
    if (!p.kind || p.wilted) return;
    const growing = p.g < 3;
    if (growing && thirstOn() && p.thirst === 0) {
      p.thirstIn -= dt;
      if (p.thirstIn <= 0) { p.thirst = 0.0001; sfx.thirsty(); }
    }
    if (p.thirst > 0) {
      p.thirst += dt;
      if (p.thirst > cfg.droop + cfg.wilt) {
        p.wilted = true;
        p.pest = null;
        p.thirst = 0;
        const c = patchCentre(i);
        const s = toScreen(c.x, c.y);
        floatText(s.x, s.y - geo.cell * 0.5, 'Oh no! 🥀', 'bad');
        sfx.wilt();
        for (const f of friends) if (f.patch === i) f.mode = 'out';
        return;
      }
    }
    const droopy = p.thirst > cfg.droop;
    p.droop += ((droopy ? 1 : 0) - p.droop) * Math.min(1, dt * 4);
    if (growing && !p.pest && !droopy) {
      const before = Math.floor(p.g);
      p.g += (dt * growMult) / cfg.stage;
      if (p.g >= 3) bloom(i);
      else if (Math.floor(p.g) > before) p.pop = 0.7;
    }
  });

  for (const f of friends) {
    if (f.delay > 0) { f.delay -= dt; continue; }
    if (f.mode === 'out') {
      f.y -= 200 * dt;
      f.x += f.dir * 90 * dt;
      continue;
    }
    const c = patchCentre(f.patch);
    const hx = c.x + Math.cos(performance.now() / 650 + f.phase) * geo.cell * 0.3;
    const hy = c.y - geo.cell * 0.62 + Math.sin(performance.now() / 320 + f.phase) * geo.cell * 0.1;
    if (f.mode === 'in') {
      const dx = hx - f.x;
      const dy = hy - f.y;
      const d = Math.hypot(dx, dy);
      const step = Math.min(d, 190 * dt);
      f.x += (dx / (d || 1)) * step;
      f.y += (dy / (d || 1)) * step + (reduced ? 0 : Math.sin(performance.now() / 120 + f.phase) * 30 * dt);
      if (Math.abs(dx) > 2) f.dir = dx > 0 ? 1 : -1;
      if (d < 8) {
        f.mode = 'stay';
        left = Math.min(total, left + FRIEND_BONUS);
        const s = toScreen(f.x, f.y);
        floatText(s.x, s.y - 20, `+${FRIEND_BONUS}s ☀️`, 'good');
        sfx.friend();
        renderHud();
      }
    } else {
      f.dir = hx > f.x ? 1 : -1;
      f.x = hx;
      f.y = hy;
    }
  }
  const before = friends.length;
  friends = friends.filter((f) => f.y > -60 && f.x > -80 && f.x < geo.w + 80);
  if (friends.length !== before) renderHud();

  for (const b of flyers) {
    b.vy += 300 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += dt * 8;
    b.life -= dt;
  }
  flyers = flyers.filter((b) => b.life > 0);
}

// ---------- drawing ----------
const sunProgress = () => clamp(1 - left / total, 0, 1);

function drawSky(t) {
  const p = sunProgress();
  const warm = clamp((p - 0.45) / 0.55, 0, 1);
  const sky = ctx.createLinearGradient(0, 0, 0, geo.horizon);
  sky.addColorStop(0, mix('#bfe6ff', '#c9b8f0', warm * 0.8));
  sky.addColorStop(0.6, mix('#dcf2ff', '#ffc6c6', warm));
  sky.addColorStop(1, mix('#f1fbff', '#ffd9b0', warm));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, geo.w, geo.horizon + 2);

  // the sun travels across the sky and sinks behind the hills at sunset
  const sx = geo.w * (0.1 + 0.8 * p);
  const arc = Math.sin(Math.PI * (0.14 + 0.86 * p)) ** 0.7; // up from the morning, down behind the hills
  const lowY = geo.horizon - 6;
  const highY = geo.top + 34;
  const sy = lowY - (lowY - highY) * arc;

  // clouds drifting
  const drift = reduced ? 0 : t * 8;
  for (const [i, cx, cy, s] of [[0, 0.15, 0.35, 46], [1, 0.62, 0.6, 38], [2, 0.92, 0.28, 34]]) {
    const x = ((cx * (geo.w + 160) + drift * (1 + i * 0.3)) % (geo.w + 160)) - 80;
    drawCloud(ctx, x, geo.top + (geo.horizon - geo.top) * cy, s, 0.85);
  }
  drawSun(ctx, sx, sy, 22, t, warm, reduced);

  // soft hills on the horizon
  ctx.fillStyle = mix('#bfeab8', '#e8d7b8', warm * 0.4);
  ctx.beginPath();
  ctx.moveTo(0, geo.horizon);
  ctx.quadraticCurveTo(geo.w * 0.22, geo.horizon - 46, geo.w * 0.48, geo.horizon - 8);
  ctx.quadraticCurveTo(geo.w * 0.75, geo.horizon - 52, geo.w, geo.horizon - 14);
  ctx.lineTo(geo.w, geo.horizon + 4);
  ctx.lineTo(0, geo.horizon + 4);
  ctx.fill();
}

function drawMeadow(t) {
  const warm = clamp((sunProgress() - 0.45) / 0.55, 0, 1);
  const g = ctx.createLinearGradient(0, geo.horizon, 0, geo.h);
  g.addColorStop(0, mix('#c9f2c0', '#e2ecbc', warm * 0.5));
  g.addColorStop(1, mix('#a8e3a6', '#cfe0a8', warm * 0.5));
  ctx.fillStyle = g;
  ctx.fillRect(0, geo.horizon, geo.w, geo.h - geo.horizon);
  drawFence(ctx, geo.w, geo.horizon + 10, 40);
  for (const d of decor) {
    if (d.kind === 'tuft') {
      ctx.strokeStyle = 'rgba(90,175,110,0.55)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const sw = reduced ? 0 : Math.sin(t * 1.5 + d.x * 0.05) * 1.5;
      ctx.beginPath();
      ctx.moveTo(d.x - 4 * d.s, d.y); ctx.lineTo(d.x - 6 * d.s + sw, d.y - 8 * d.s);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + sw, d.y - 11 * d.s);
      ctx.moveTo(d.x + 4 * d.s, d.y); ctx.lineTo(d.x + 6 * d.s + sw, d.y - 8 * d.s);
      ctx.stroke();
    } else {
      ctx.fillStyle = d.c;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.283;
        ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * 3 * d.s, d.y + Math.sin(a) * 3 * d.s, 2.4 * d.s, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(d.x, d.y, 1.8 * d.s, 0, 6.283); ctx.fill();
    }
  }
}

function drawPatches(t) {
  const c = geo.cell;
  patches.forEach((p, i) => {
    const { x, y } = patchCentre(i);
    drawSoil(ctx, x, y, c * 0.4, c * 0.17, p.wet, !p.kind, t);
  });
  // plants in row order so lower rows overlap the ones behind
  patches.forEach((p, i) => {
    if (!p.kind) return;
    const { x, y } = patchCentre(i);
    drawPlant(ctx, x, y - c * 0.02, c, p, t, reduced);
  });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  patches.forEach((p, i) => {
    if (!p.kind) return;
    const { x, y } = patchCentre(i);
    if (p.pest) {
      const wob = reduced ? 0 : Math.sin(t * 9 + p.pest.phase) * 0.18;
      const crawl = reduced ? 0 : Math.sin(t * 2 + p.pest.phase) * c * 0.04;
      ctx.save();
      ctx.translate(x + p.pest.x * c + crawl, y + p.pest.y * c);
      ctx.rotate(wob);
      ctx.fillStyle = 'rgba(255,90,120,0.22)';
      ctx.beginPath(); ctx.arc(0, 0, c * 0.15, 0, 6.283); ctx.fill();
      ctx.font = `${Math.round(c * 0.2)}px serif`;
      ctx.fillStyle = '#000';
      ctx.fillText('🐛', 0, 0);
      ctx.restore();
    }
    if (p.thirst > 0 && !p.wilted) {
      const bob = reduced ? 0 : Math.sin(t * 4 + i) * 3;
      const urgent = p.thirst > cfg.droop;
      const r = c * (urgent ? 0.13 : 0.115) * (reduced ? 1 : 1 + (urgent ? 0.08 * Math.sin(t * 10) : 0));
      const top = Math.max(0.3, plantTop(p.g) + 0.06);
      drawBubble(ctx, x + c * 0.24, y - c * top + bob, r, '💧', urgent ? 'rgba(255,130,140,0.8)' : undefined);
    }
    if (p.wilted) drawBubble(ctx, x + c * 0.24, y - c * Math.max(0.3, plantTop(p.g) + 0.04), c * 0.1, '🌱'); // tap to plant again
    if (p.splash > 0) drawCan(ctx, x, y, c, p.splash, reduced);
  });
}

function drawFriends(t) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of friends) {
    if (f.delay > 0) continue;
    ctx.save();
    ctx.translate(f.x, f.y);
    const flap = reduced ? 1 : f.emoji === '🦋' ? 0.55 + 0.45 * Math.abs(Math.sin(t * 9 + f.phase)) : 1;
    ctx.scale(-f.dir * flap, 1); // emoji face left; flip to face where it flies
    ctx.rotate(reduced ? 0 : Math.sin(t * 5 + f.phase) * 0.15);
    ctx.font = `${Math.round(geo.cell * 0.22)}px serif`;
    ctx.fillStyle = '#000';
    ctx.fillText(f.emoji, 0, 0);
    ctx.restore();
  }
  for (const b of flyers) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.globalAlpha = Math.min(1, b.life * 2);
    ctx.font = `${Math.round(geo.cell * 0.2)}px serif`;
    ctx.fillStyle = '#000';
    ctx.fillText(b.emoji, 0, 0);
    ctx.restore();
  }
}

function draw(t) {
  if (body.dataset.state === 'menu') return;
  ctx.clearRect(0, 0, geo.w, geo.h);
  drawSky(t);
  drawMeadow(t);
  drawPatches(t);
  drawFriends(t);
}

// ---------- finish card bouquet ----------
const bq = $('#bq');
const bctx = bq.getContext('2d');
function setupSmallCanvas(c, cx, w, h) {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  c.width = w * d;
  c.height = h * d;
  cx.setTransform(d, 0, 0, d, 0, 0);
}
function drawFinish(t) {
  bctx.clearRect(0, 0, 200, 136);
  bctx.fillStyle = 'rgba(255,150,190,0.5)';
  for (let i = 0; i < 5; i++) {
    const k = ((t * 0.35 + i / 5) % 1);
    const x = 30 + ((i * 47) % 140) + (reduced ? 0 : Math.sin(t * 2 + i) * 6);
    heart(bctx, x, 130 - k * 120, 5 + (i % 3));
  }
  drawBouquet(bctx, 100, 64, 92, pickedFlowers.slice(-13), t, reduced);
}

// ---------- menu hero ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
const heroPlants = [
  { kind: 'tulip', col: 0, g: 3, droop: 0, phase: 0.2, side: 1, pop: 0 },
  { kind: 'daisy', col: 0, g: 3, droop: 0, phase: 1.3, side: -1, pop: 0 },
  { kind: 'sunflower', col: 0, g: 2.7, droop: 0, phase: 2.1, side: 1, pop: 0 },
];
function drawHero(t) {
  hctx.clearRect(0, 0, 260, 170);
  drawSun(hctx, 214, 34, 18, t, 0, reduced);
  drawSoil(hctx, 130, 142, 112, 22, 0);
  drawPlant(hctx, 74, 140, 128, heroPlants[2], t, reduced);
  drawPlant(hctx, 186, 140, 128, heroPlants[1], t, reduced);
  drawPlant(hctx, 130, 146, 150, heroPlants[0], t, reduced);
  hctx.textAlign = 'center';
  hctx.textBaseline = 'middle';
  hctx.font = '26px serif';
  hctx.fillStyle = '#000';
  const bx = reduced ? 46 : 46 + Math.sin(t * 0.9) * 18;
  const by = reduced ? 46 : 46 + Math.sin(t * 1.8) * 10;
  hctx.save();
  hctx.translate(bx, by);
  hctx.scale(reduced ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(t * 8)), 1);
  hctx.fillText('🦋', 0, 0);
  hctx.restore();
  hctx.font = '20px serif';
  hctx.fillText('🐝', reduced ? 168 : 168 + Math.cos(t * 1.3) * 14, reduced ? 70 : 70 + Math.sin(t * 2.6) * 7);
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  const state = body.dataset.state;
  if (state === 'playing') update(dt);
  if (state !== 'menu') { draw(t); syncHooks(); }
  if (state === 'menu') drawHero(t);
  if (state === 'level-complete') drawFinish(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap a patch ----------
function patchAt(clientX, clientY) {
  const r = boardEl.getBoundingClientRect();
  const lx = clientX - r.left - geo.gx;
  const ly = clientY - r.top - geo.gy;
  const col = Math.floor(lx / geo.cell);
  const row = Math.floor(ly / geo.cell);
  if (col < 0 || col > 2 || row < 0 || row > 2) return -1;
  return row * 3 + col;
}
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet, #hud')) return;
  const i = patchAt(e.clientX, e.clientY);
  if (i >= 0) tapPatch(i);
});

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); layout(); });
lockZoom();
mountGameMenu('garden-friends');

layout();
setupSmallCanvas(hero, hctx, 260, 170);
setupSmallCanvas(bq, bctx, 200, 136);
renderMute();
showMenu();
requestAnimationFrame(tick);
