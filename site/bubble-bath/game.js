// Bubble Bath: a bunny relaxes in a pastel bathtub while soap bubbles float up. Tap a bubble to
// pop it and every touching bubble of the same colour (4+ = "Bubbly!" and bonus seconds).
// Some bubbles hold a rubber duck: pop them to free the ducks onto the shelf before the bath
// water cools. 5 levels, stars by time left. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText, flyTo,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { COLOURS, drawBath, drawBubble, drawHeart, drawSparkle, tubGeometry } from '/bubble-bath/art.js';

const LEVELS = 5;
const BONUS = 3; // seconds for a chain of 4+
const TOUCH = 6; // px gap that still counts as "touching"

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#tub');
const ctx = canvas.getContext('2d');
const levelEl = $('#level');
const thermoEl = $('#thermo');
const timebar = $('#timebar');
const warmEl = timebar.querySelector('.warm');
const coolEl = timebar.querySelector('.cool');
const slotsEl = $('#slots');
const ducksEl = $('#ducks');
const goalEl = $('#goal');
const muteBtn = $('#mute');

const safeProbe = document.createElement('div'); // measures env(safe-area-inset-bottom)
safeProbe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);pointer-events:none;visibility:hidden';
document.body.append(safeProbe);

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedParam = Number(params.get('speed'));
const speedMult = params.has('speed') && Number.isFinite(speedParam) ? Math.max(0.02, speedParam) : 1; // tests: ?speed=0.1
const timeOverride = Number(params.get('time')) || null; // tests: ?time=1
const goalOverride = Number(params.get('goal')) || null; // tests: ?goal=1

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('bb.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  plip: (i) => { const s = Math.min(i, 10) * 2; tone(note(12 + s), 0.06, 'sine', 0.11); tone(note(19 + s), 0.05, 'sine', 0.05, 0.03); },
  bubbly: () => [0, 4, 7, 11, 14].forEach((s, i) => tone(note(s + 12), 0.14, 'sine', 0.07, 0.12 + i * 0.05)),
  squeak: () => { tone(988, 0.06, 'triangle', 0.08); tone(1319, 0.1, 'triangle', 0.07, 0.07); },
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.3, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffadd0', '#9ff0cb', '#ffe78c', '#cdb8ff', '#ade0ff', '#ffffff'], reduced });
const overlay = createOverlay();

// Level n: free n+2 ducks; more colours and faster bubbles later.
const config = (n) => ({
  goal: goalOverride ?? n + 2,
  colours: [3, 3, 4, 4, 5][n - 1],
  rise: (26 + n * 6) * speedMult,
  time: timeOverride ?? 40 + n * 5,
  maxDucks: n >= 3 ? 2 : 1, // duck bubbles floating at once
  duckEvery: Math.max(1.6, 3.2 - n * 0.3) / Math.max(speedMult, 0.25),
});

const g = { w: 0, h: 0, tub: null, tubW: 0 };
let level = 1;
let cfg = config(1);
let bubbles = [];
let parts = []; // splash sparkles + pop rings
let hearts = [];
let timeLeft = 0;
let freed = 0;
let popped = 0;
let bubblies = 0;
let spawnIn = 0;
let duckIn = 0;
let finishIn = -1; // counts down once the last duck is free
let happy = 0;
let nextId = 1;

const setState = (s) => {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
};

function layout() {
  const r = boardEl.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = r.width * d;
  canvas.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  g.w = r.width;
  g.h = r.height;
  g.tubW = clamp(r.width * 0.72, 220, 320);
  const safeB = safeProbe.getBoundingClientRect().height;
  g.tub = tubGeometry(g.w / 2, g.h - 10 - safeB, g.tubW);
}
const bubbleR = () => clamp(g.w * 0.062, 20, 28);
const toScreen = (x, y) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + x, y: r.top + y }; };

// ---------- progress ----------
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
  const total = Object.values(stars).reduce((a, c) => a + c, 0);
  $('#total').textContent = total ? `★ ${total} / ${LEVELS * 3}` : 'Start with level 1 🫧';
}
function showMenu() { renderMenu(); setState('menu'); }

// ---------- HUD ----------
function renderShelf() {
  slotsEl.replaceChildren();
  for (let i = 0; i < cfg.goal; i++) {
    const s = document.createElement('span');
    s.className = 'duck-slot';
    s.dataset.filled = String(i < freed);
    s.textContent = '🦆';
    slotsEl.append(s);
  }
}
function renderHud() {
  ducksEl.textContent = String(freed);
  goalEl.textContent = String(cfg.goal);
  boardEl.dataset.popped = String(popped);
  boardEl.dataset.bubbly = String(bubblies);
}
let lastLeft = '';
function renderThermo() {
  const k = clamp(timeLeft / cfg.time, 0, 1);
  timebar.style.transform = `scaleX(${k})`;
  warmEl.style.opacity = String(clamp(k * 1.6, 0, 1));
  coolEl.style.opacity = String(clamp(1 - k * 1.6, 0, 1));
  thermoEl.classList.toggle('cold', k < 0.25);
  const left = String(Math.max(0, Math.ceil(timeLeft)));
  if (left !== lastLeft) { thermoEl.dataset.left = left; lastLeft = left; }
}

// ---------- bubbles ----------
function makeBubble(x, y, c, extra = {}) {
  return {
    id: nextId++, x, y, c, r: bubbleR() * (0.85 + rand() * 0.3), duck: false,
    phase: rand() * 6.28, rise: cfg.rise * (0.85 + rand() * 0.3), vx: 0, wob: 8 + rand() * 10,
    grow: 0, popIn: -1, ...extra,
  };
}

// A clump of k bubbles side by side; neighbours often share a colour so chains happen.
function spawnClump(x, y, k, opts = {}) {
  const rise = cfg.rise * (0.85 + rand() * 0.3);
  const phase = rand() * 6.28;
  const wob = 8 + rand() * 10;
  const vx = opts.vx ?? 0;
  let c = opts.colour ?? Math.floor(rand() * cfg.colours);
  let prev = null;
  const made = [];
  for (let i = 0; i < k; i++) {
    if (i > 0 && !opts.same && rand() > 0.6) c = Math.floor(rand() * cfg.colours);
    const b = makeBubble(x, y, c, { rise, phase, wob, vx, grow: opts.grown ? 1 : 0 });
    if (prev) {
      const a = (opts.angles ? opts.angles[i - 1] : rand() * Math.PI * 2);
      const d = prev.r + b.r + 1;
      b.x = prev.x + Math.cos(a) * d;
      b.y = prev.y + Math.sin(a) * d;
    }
    made.push(b);
    prev = opts.angles ? b : pick(made);
  }
  bubbles.push(...made);
  return made;
}

function spawnFromTub() {
  const T = g.tub;
  const side = rand() < 0.5 ? -1 : 1; // from the foam heaps either side of the bunny
  const off = side * T.w * (0.22 + rand() * 0.18);
  spawnClump(T.cx + off, T.rimY - bubbleR() * 1.4, 1 + Math.floor(rand() * 4), { vx: -off * 0.15 + (rand() - 0.5) * 80 });
}

function spawnDuck(x, y, grown = false) {
  const T = g.tub;
  const off = (rand() < 0.5 ? -1 : 1) * T.w * (0.22 + rand() * 0.18);
  const b = makeBubble(x ?? T.cx + off, y ?? T.rimY - bubbleR() * 1.4, Math.floor(rand() * cfg.colours), {
    duck: true, vx: x == null ? -off * 0.1 + (rand() - 0.5) * 50 : 0, grow: grown ? 1 : 0,
  });
  b.r = bubbleR() * 1.25;
  bubbles.push(b);
  return b;
}

function prefill() {
  const R = bubbleR();
  const top = 70;
  const bottom = g.tub.headY - g.tub.headR - R * 2;
  // a starter clump of 4 same-coloured bubbles (it teaches the chain pop)
  const sx = g.w * 0.24;
  const sy = top + (bottom - top) * 0.62;
  spawnClump(sx, sy, 4, { colour: 0, same: true, grown: true, angles: [0, Math.PI / 2, Math.PI] });
  // the first duck bubble always floats in the middle
  const dx = g.w * 0.64;
  const dy = top + (bottom - top) * 0.42;
  spawnDuck(dx, dy, true);
  for (let i = 0, tries = 0; i < 13 && tries < 300; tries++) {
    const x = R + rand() * (g.w - 2 * R);
    const y = top + rand() * (bottom - top);
    if (Math.hypot(x - sx - R, y - sy - R) < R * 5 || Math.hypot(x - dx, y - dy) < R * 3.5) continue; // keep clear of the starters
    spawnClump(x, y, 1 + Math.floor(rand() * 3), { grown: true });
    i++;
  }
  separate(12);
}

function separate(iterations = 1) {
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i];
      for (let j = i + 1; j < bubbles.length; j++) {
        const b = bubbles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const min = a.r + b.r;
        if (d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
  }
  const T = g.tub;
  const keep = T.headR * 1.25; // keep the bunny's face clear
  for (const b of bubbles) {
    const dx = b.x - T.cx;
    const dy = b.y - T.headY;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d < keep + b.r) { const k = (keep + b.r - d) / d; b.x += dx * k; b.y += dy * k; }
    b.x = clamp(b.x, b.r, g.w - b.r);
    b.y = Math.min(b.y, T.rimY - b.r * 0.6); // never sink into the tub
  }
}

const touching = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= a.r + b.r + TOUCH;

// Same-colour bubbles connected to `start` (breadth first), with their depth for the pop wave.
function groupOf(start) {
  const seen = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    for (const b of bubbles) {
      if (!seen.has(b) && b.popIn < 0 && b.c === start.c && touching(cur, b)) {
        seen.set(b, seen.get(cur) + 1);
        queue.push(b);
      }
    }
  }
  return seen;
}

// ---------- level flow ----------
function startLevel(n) {
  sound.unlock();
  layout();
  level = n;
  cfg = config(n);
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7919 + n) : Math.random;
  bubbles = [];
  parts = [];
  hearts = [];
  timeLeft = cfg.time;
  freed = 0;
  popped = 0;
  bubblies = 0;
  spawnIn = 0.4;
  duckIn = cfg.duckEvery;
  finishIn = -1;
  happy = 0;
  levelEl.textContent = `Level ${n}`;
  prefill();
  renderShelf();
  renderHud();
  setState('playing');
  renderThermo();
}

function pop(b, i) {
  bubbles = bubbles.filter((x) => x !== b);
  popped += 1;
  const col = COLOURS[b.c];
  parts.push({ ring: true, x: b.x, y: b.y, r: b.r, life: 0.35, max: 0.35, colour: '#ffffff' });
  if (!reduced) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + Math.random() * 0.5;
      const sp = 70 + Math.random() * 90;
      parts.push({
        x: b.x + Math.cos(a) * b.r * 0.7, y: b.y + Math.sin(a) * b.r * 0.7,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.55, max: 0.55,
        s: 3 + Math.random() * 3, colour: k % 3 ? col.base : '#ffffff', star: k % 3 === 0,
      });
    }
  }
  sfx.plip(i);
  if (b.duck) freeDuck(b);
  renderHud();
}

function freeDuck(b) {
  if (freed >= cfg.goal) return;
  freed += 1;
  const slot = slotsEl.children[freed - 1];
  const p = toScreen(b.x, b.y);
  sfx.squeak();
  floatText(p.x, p.y - 26, pick(['Quack! 🦆', 'Free! 🦆', 'Squeak!'], Math.random), 'good');
  if (slot) {
    slot.dataset.filled = 'true';
    flyTo(p.x, p.y, '🦆', slot, 34);
  }
  if (freed >= cfg.goal) { finishIn = 0.8; happy = 1; }
}

function tapAt(x, y) {
  let best = null;
  let bd = Infinity;
  for (const b of bubbles) {
    if (b.popIn >= 0) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < b.r + 12 && d - b.r < bd) { bd = d - b.r; best = b; }
  }
  if (!best) return;
  const group = groupOf(best);
  for (const [b, depth] of group) b.popIn = reduced ? 0 : depth * 0.07;
  if (group.size >= 4) {
    bubblies += 1;
    timeLeft = Math.min(cfg.time, timeLeft + BONUS);
    const p = toScreen(best.x, best.y);
    floatText(clamp(p.x, 110, innerWidth - 110), Math.max(p.y - 40, boardEl.getBoundingClientRect().top + 110), `Bubbly! +${BONUS}s`, 'good big');
    fx.burst(p.x, p.y, 22);
    sfx.bubbly();
    replayClass(thermoEl, 'warmup');
  }
  renderHud();
}

function levelComplete() {
  const k = timeLeft / cfg.time;
  const stars = k > 0.5 ? 3 : k > 0.2 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  if (level > store.read('cleared', 0)) store.write('cleared', level);
  setState('level-complete');
  sfx.win();
  happy = 1;
  setTimeout(() => fx.shower(150), 300);
  const last = level === LEVELS;
  const n = level;
  // let the bunny splash about for a moment before the card comes up
  setTimeout(() => body.dataset.state === 'level-complete' && level === n && overlay.show({
    kind: 'win',
    emoji: last ? '🛁' : '🦆',
    title: last ? 'Squeaky clean!' : `${cfg.goal} ${cfg.goal === 1 ? 'duck' : 'ducks'} free!`,
    stars,
    text: last ? 'Every duck is home. Bunny is all bubbly and happy 💕' : `Level ${n} done${prev && stars > prev ? ' · new best!' : ''}`,
    button: last ? 'Back to the levels' : 'Next level',
    onButton: last ? showMenu : () => startLevel(n + 1),
  }), 900);
}

function levelFailed() {
  timeLeft = 0;
  setState('level-failed');
  renderThermo();
  sfx.lose();
  const n = level;
  overlay.show({
    kind: 'lose',
    emoji: '🥶',
    title: 'The water went cold!',
    text: `${freed} of ${cfg.goal} ${cfg.goal === 1 ? 'duck' : 'ducks'} free. Warm it up for another go?`,
    button: 'Warm it up',
    onButton: () => startLevel(n),
  });
}

// ---------- update ----------
function moveBubbles(dt, t, spawning) {
  for (const b of bubbles) {
    b.grow = Math.min(1, b.grow + dt * 2.5);
    b.vx *= Math.max(0, 1 - dt * 0.9);
    const sway = reduced ? 0 : Math.cos(t * 1.2 + b.phase) * b.wob;
    b.x += (b.vx + sway) * dt;
    b.y -= b.rise * dt;
  }
  separate();
  bubbles = bubbles.filter((b) => b.y > -b.r * 1.2); // drifted off the top (a duck comes back later)
  if (!spawning) return;
  const target = Math.round((g.w * g.h) / 6800);
  spawnIn -= dt;
  if (spawnIn <= 0 && bubbles.length < target) { spawnFromTub(); spawnIn = 0.55 / Math.max(speedMult, 0.25); }
  const ducksOut = bubbles.filter((b) => b.duck).length;
  duckIn -= dt;
  if (duckIn <= 0 && ducksOut < cfg.maxDucks && freed + ducksOut < cfg.goal) { spawnDuck(); duckIn = cfg.duckEvery; }
}

function update(dt, t) {
  if (finishIn < 0) {
    timeLeft -= dt;
    if (timeLeft <= 0) { levelFailed(); return; }
  }
  moveBubbles(dt, t, finishIn < 0);
  let i = 0;
  for (const b of [...bubbles]) {
    if (b.popIn < 0) continue;
    b.popIn -= dt;
    if (b.popIn <= 0) pop(b, i++);
  }
  if (finishIn >= 0) {
    finishIn -= dt;
    if (finishIn < 0) levelComplete();
  }
  renderThermo();
}

function updateFx(dt) {
  for (const p of parts) {
    p.life -= dt;
    if (!p.ring) { p.vy += 160 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  }
  parts = parts.filter((p) => p.life > 0);
  if (happy > 0 && body.dataset.state !== 'menu' && !reduced && Math.random() < dt * 9) {
    const T = g.tub;
    hearts.push({ x: T.cx + (Math.random() - 0.5) * T.w * 0.7, y: T.rimY - T.headR, vy: 40 + Math.random() * 40, ph: Math.random() * 6, s: 9 + Math.random() * 8, life: 2.6, colour: pick(['#ff8fc0', '#ffadd0', '#cdb8ff'], Math.random) });
    // water splashes from the tub
    for (let k = 0; k < 2; k++) {
      const s = Math.random() < 0.5 ? -1 : 1;
      parts.push({ x: T.cx + s * T.w * 0.45, y: T.rimY, vx: s * (40 + Math.random() * 80), vy: -150 - Math.random() * 120, life: 0.9, max: 0.9, s: 3 + Math.random() * 3, colour: '#bfe6ff' });
    }
  }
  for (const h of hearts) { h.life -= dt; h.y -= h.vy * dt; }
  hearts = hearts.filter((h) => h.life > 0);
}

// ---------- test hooks: screen positions of a duck bubble and of a bubble to tap ----------
function exposeHooks() {
  const visible = (b) => b.popIn < 0 && b.grow > 0.6 && b.y - b.r > 56 && b.y + b.r < g.tub.rimY;
  const cx = g.w / 2;
  const cy = g.h * 0.45;
  let duck = null;
  let other = null;
  let dd = Infinity;
  let od = Infinity;
  for (const b of bubbles) {
    if (!visible(b)) continue;
    const d = Math.hypot(b.x - cx, b.y - cy);
    if (b.duck && d < dd) { dd = d; duck = b; }
    if (!b.duck && d < od) { od = d; other = b; }
  }
  let chain = null;
  let size = 0;
  for (const b of bubbles) {
    if (!visible(b) || b.duck) continue;
    const n = groupOf(b).size;
    if (n > size) { size = n; chain = b; }
  }
  const at = (b) => { if (!b) return ''; const p = toScreen(b.x, b.y); return `${Math.round(p.x)},${Math.round(p.y)}`; };
  boardEl.dataset.duckAt = at(duck);
  boardEl.dataset.bubbleAt = at(other);
  boardEl.dataset.chainAt = at(chain);
  boardEl.dataset.chainSize = String(size);
}

// ---------- drawing ----------
function draw(t) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;
  const state = body.dataset.state;
  const warmth = clamp(timeLeft / cfg.time, 0, 1);
  const mood = happy > 0 ? 'happy' : state === 'level-failed' ? 'sad' : warmth < 0.25 ? 'cold' : 'calm';
  drawBath(ctx, g.tub.cx, g.tub.bottom, g.tub.w, { t, warmth, mood, splash: happy });
  // bubbles in front of the tub float over it
  for (const b of bubbles) drawBubble(ctx, b, t);
  for (const p of parts) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    if (p.ring) {
      ctx.strokeStyle = p.colour;
      ctx.lineWidth = 3 * a;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + (1 - a) * 0.6), 0, 6.283); ctx.stroke();
    } else if (p.star) drawSparkle(ctx, p.x, p.y, p.s * 1.6, p.colour);
    else { ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  for (const h of hearts) drawHeart(ctx, h.x + Math.sin(t * 2 + h.ph) * 10, h.y, h.s, h.colour, clamp(h.life, 0, 1));
}

// ---------- menu hero: the bunny in its tub, with a few bubbles ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
const HERO_BUBBLES = [
  { x: 40, y: 70, r: 17, c: 0, phase: 0 }, { x: 218, y: 52, r: 20, c: 3, phase: 1, duck: true },
  { x: 78, y: 28, r: 12, c: 1, phase: 2 }, { x: 186, y: 104, r: 13, c: 2, phase: 3 },
  { x: 138, y: 16, r: 10, c: 4, phase: 4 },
];
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 260 * d;
  hero.height = 210 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, 260, 210);
  drawBath(hctx, 130, 204, 210, { t, warmth: 1, mood: 'calm' });
  for (const b of HERO_BUBBLES) {
    const y = reduced ? b.y : b.y + Math.sin(t * 1.3 + b.phase) * 6;
    drawBubble(hctx, { ...b, y }, t);
  }
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  const state = body.dataset.state;
  if (state === 'playing') update(dt, t);
  else if (state === 'level-complete' || state === 'level-failed') moveBubbles(dt * 0.6, t, false);
  updateFx(dt);
  draw(t);
  if (body.dataset.state === 'menu') drawHero(t);
  else exposeHooks();
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap a bubble (on pointerdown) ----------
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  const r = boardEl.getBoundingClientRect();
  tapAt(e.clientX - r.left, e.clientY - r.top);
});

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); if (body.dataset.state !== 'playing') layout(); });
lockZoom();
mountGameMenu('bubble-bath');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
