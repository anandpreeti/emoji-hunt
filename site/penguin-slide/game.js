// Penguin Slide: a chubby penguin slides down a snowy hill towards its igloo. Tap to hop,
// tap again in the air for a small double hop. Snowballs and ice blocks cost a heart; fish are
// for collecting. 5 levels, each a run of a set length that ends at the igloo. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { drawPenguin, drawIgloo, drawSnowball, drawIceBlock } from '/penguin-slide/art.js';

const LEVELS = 5;
const HEARTS = 3;
const SLOPE = 0.12; // the hill drops 12px for every 100px to the right
const GRAVITY = 1500;
const HOP = 640; // first hop
const HOP2 = 500; // the small double hop
const PEN_R = 34; // penguin size (it's about 2R tall)
const PEN_HW = 16; // half width of its bump box
const IGLOO_AT = 150; // the igloo stands this far past the finish line
const IGLOO_R = 72;
const TAU = Math.PI * 2;

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#slope');
const ctx = canvas.getContext('2d');
const heartsEl = $('#hearts');
const fishEl = $('#fish');
const levelEl = $('#level');
const timebar = $('#timebar');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedMult = Math.max(0.1, Number(params.get('speed')) || 1); // tests: ?speed=2
const lengthOverride = Number(params.get('length')) || null; // tests: ?length=400
const firstAt = Number(params.get('first')) || 520; // where the first obstacle (a snowball) sits

let rand = Math.random;

const store = makeStore('ps.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  hop: () => { tone(note(0, 440), 0.09, 'sine', 0.1); tone(note(7, 440), 0.12, 'sine', 0.08, 0.05); },
  hop2: () => { tone(note(9, 440), 0.08, 'triangle', 0.09); tone(note(14, 440), 0.12, 'triangle', 0.07, 0.04); },
  fish: (n) => tone(note(12 + (n % 5) * 2), 0.1, 'triangle', 0.08),
  oof: () => { tone(220, 0.12, 'triangle', 0.1); tone(150, 0.25, 'sine', 0.12, 0.07); },
  land: () => tone(180, 0.05, 'sine', 0.05),
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.3, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#a8e2ff', '#ff9ccb', '#c9b6ff', '#ffe08a', '#ffffff'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, penX: 0, gy: 0, sky: null };
const pen = { hy: 0, vy: 0, hops: 0, squash: 0, safe: 0, flap: 0 };
let level = 1;
let length = 3000;
let dist = 0;
let hearts = HEARTS;
let fishCount = 0;
let obstacles = [];
let fishes = [];
let puffs = []; // snow puffs and sparkles drawn on the hill
let shake = 0;
let end = null; // { t } while the penguin waddles into the igloo
let overlayTimer = 0;

const setState = (s) => {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
};

const config = (n) => ({
  speed: (200 + (n - 1) * 30) * speedMult,
  length: lengthOverride ?? 3000 + (n - 1) * 600,
  gapMin: [0, 480, 430, 390, 350, 320][n],
  tall: n >= 3 ? 0.1 + (n - 3) * 0.08 : 0, // share of tall ice blocks (a double hop helps)
});

// ---------- layout + scenery ----------
const flakes = [];
function layout() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  g.w = innerWidth;
  g.h = innerHeight;
  canvas.width = g.w * d;
  canvas.height = g.h * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  g.penX = Math.round(g.w * 0.27);
  g.gy = Math.round(g.h * 0.74);
  g.sky = ctx.createLinearGradient(0, 0, 0, g.gy);
  g.sky.addColorStop(0, '#bfe4ff');
  g.sky.addColorStop(0.55, '#e2dcff');
  g.sky.addColorStop(1, '#ffe2ef');
  if (!flakes.length) {
    const r = mulberry32(7);
    for (let i = 0; i < 70; i++) {
      flakes.push({ x: r() * g.w, y: r() * g.h, z: 0.4 + r() * 0.8, ph: r() * TAU });
    }
  }
}
const groundY = (sx) => g.gy + (sx - g.penX) * SLOPE;
const sxOf = (wx) => g.penX + (wx - dist); // world x → screen x
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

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
  $('#total').textContent = total ? `★ ${total} / ${LEVELS * 3}` : 'Start with level 1 🐧';
}
function showMenu() { clearTimeout(overlayTimer); renderMenu(); setState('menu'); }

// ---------- level flow ----------
function renderHud(hit = false) {
  heartsEl.dataset.hearts = String(hearts);
  heartsEl.textContent = '❤️'.repeat(hearts) + '🤍'.repeat(HEARTS - hearts);
  if (hit) replayClass(heartsEl, 'hurt');
  fishEl.textContent = String(fishCount);
  fishEl.dataset.fish = String(fishCount);
}

function build(n) {
  const cfg = config(n);
  obstacles = [];
  fishes = [];
  const addFish = (x, h) => { if (x < length - 120) fishes.push({ x, h, got: false, ph: rand() * TAU }); };
  // a welcome row of fish on the snow, collected without hopping
  for (const x of [220, 262, 304]) addFish(x, 28);
  let x = firstAt;
  let i = 0;
  while (x < length - 260) {
    const first = i === 0; // the first obstacle is always a snowball at ?first= (default 520)
    let o;
    if (first || rand() < 0.5) {
      const r = first ? 22 : 20 + rand() * 6;
      o = { kind: 'ball', x, r, hw: r * 0.85, h: r * 2 };
    } else {
      const tall = rand() < cfg.tall;
      const w = 42 + rand() * 10;
      o = { kind: 'block', x, w, hw: w * 0.45, h: tall ? 66 : 34 + rand() * 10 };
    }
    Object.assign(o, { hit: false, fly: 0, vx: 0, vy: 0, oy: 0, rot: 0, alpha: 1 });
    obstacles.push(o);
    // an arc of fish over the obstacle rewards a good hop
    if (!first && rand() < 0.55) {
      addFish(x - 56, o.h + 46);
      addFish(x, o.h + 76);
      addFish(x + 56, o.h + 46);
    }
    const gap = cfg.gapMin + rand() * 220;
    if (rand() < 0.6) for (const k of [-30, 0, 30]) addFish(x + gap * 0.5 + k * 1.4, 28);
    x += gap;
    i += 1;
  }
}

function startLevel(n) {
  sound.unlock();
  clearTimeout(overlayTimer);
  layout();
  level = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7919 + n) : Math.random;
  length = config(n).length;
  dist = 0;
  hearts = HEARTS;
  fishCount = 0;
  puffs = [];
  shake = 0;
  end = null;
  Object.assign(pen, { hy: 0, vy: 0, hops: 0, squash: 0, safe: 0, flap: 0 });
  build(n);
  levelEl.textContent = `Level ${n}`;
  timebar.style.transform = 'scaleX(0)';
  renderHud();
  setState('playing');
}

function hop() {
  if (body.dataset.state !== 'playing') return;
  if (pen.hops === 0) { pen.vy = HOP; pen.hops = 1; pen.flap = 1; sfx.hop(); }
  else if (pen.hops === 1) { pen.vy = HOP2; pen.hops = 2; pen.flap = 1; sfx.hop2(); }
}

const toScreen = (sx, sy) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + sx, y: r.top + sy }; };

function bump(o) {
  o.hit = true;
  hearts -= 1;
  pen.safe = 1.2 / speedMult;
  shake = 1;
  const sx = sxOf(o.x);
  const gy = groundY(sx);
  if (o.kind === 'ball') { // the snowball bursts into a puff of snow
    o.alpha = 0;
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI - Math.PI;
      puffs.push({ wx: o.x, y: gy - o.r, vx: Math.cos(a) * 160, vy: Math.sin(a) * 200, life: 0.7, r: 3 + rand() * 4, c: '#ffffff' });
    }
  } else { // the ice block gets knocked away, spinning
    o.vx = 220;
    o.vy = -260;
    o.fly = 1;
  }
  renderHud(true);
  const p = toScreen(g.penX, groundY(g.penX) - pen.hy - PEN_R * 2.3);
  floatText(p.x, p.y, 'Oof! 💫', 'bad');
  sfx.oof();
  if (hearts <= 0) levelFailed();
}

function catchFish(f) {
  f.got = true;
  fishCount += 1;
  renderHud();
  replayClass(fishEl.parentElement, 'got');
  sfx.fish(fishCount);
  const sx = sxOf(f.x);
  const sy = groundY(sx) - f.h;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    puffs.push({ wx: f.x, y: sy, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, life: 0.45, r: 2.5, c: '#ffe08a', star: true });
  }
}

function reachHome() {
  dist = length;
  const stars = hearts >= 3 ? 3 : hearts === 2 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  if (level > store.read('cleared', 0)) store.write('cleared', level);
  end = { t: 0 };
  pen.hy = 0;
  pen.vy = 0;
  setState('level-complete');
  timebar.style.transform = 'scaleX(1)';
  sfx.win();
  const p = toScreen(g.w / 2, groundY(g.w / 2) - IGLOO_R * 2.2);
  floatText(p.x, p.y, 'Home sweet home! 🏠', 'good big');
  setTimeout(() => fx.shower(150), 900);
  const last = level === LEVELS;
  const n = level;
  overlayTimer = setTimeout(() => overlay.show({
    kind: 'win',
    emoji: last ? '🏡' : '🐧',
    title: last ? 'Home for the winter!' : 'Home sweet home!',
    stars,
    text: last
      ? `All 5 slopes done, ${fishCount} 🐟 for supper. Cosy and warm 💕`
      : `Level ${n} done · ${fishCount} 🐟${prev && stars > prev ? ' · new best!' : ''}`,
    button: last ? 'Back to the levels' : 'Next level',
    onButton: last ? showMenu : () => startLevel(n + 1),
  }), 1500);
}

function levelFailed() {
  setState('level-failed');
  sfx.lose();
  const n = level;
  overlay.show({
    kind: 'lose',
    emoji: '🥶',
    title: 'Too many bumps!',
    text: `You slid ${Math.round((dist / length) * 100)}% of the way. Try again?`,
    button: 'Try again',
    onButton: () => startLevel(n),
  });
}

// ---------- update ----------
function nextGap() {
  let best = -1;
  for (const o of obstacles) {
    if (o.hit || o.x + o.hw < dist - PEN_HW) continue;
    const gap = Math.max(0, o.x - o.hw - (dist + PEN_HW));
    if (best < 0 || gap < best) best = gap;
  }
  return best;
}

function update(dt) {
  const cfg = config(level);
  dist += cfg.speed * dt;

  // hopping
  if (pen.hops > 0 || pen.hy > 0) {
    pen.vy -= GRAVITY * dt;
    pen.hy += pen.vy * dt;
    if (pen.hy <= 0) { pen.hy = 0; pen.vy = 0; pen.hops = 0; pen.squash = 1; sfx.land(); }
  }
  pen.safe = Math.max(0, pen.safe - dt);

  for (const o of obstacles) {
    if (o.hit) continue;
    if (Math.abs(o.x - dist) < o.hw + PEN_HW && pen.hy < o.h - 4) {
      if (pen.safe > 0) continue; // blinking: slides right through
      bump(o);
      if (body.dataset.state !== 'playing') return;
    }
  }
  for (const f of fishes) {
    if (!f.got && Math.hypot(f.x - dist, f.h - (pen.hy + PEN_R)) < 34) catchFish(f);
  }
  if (dist >= length) { reachHome(); return; }

  timebar.style.transform = `scaleX(${clamp(dist / length, 0, 1)})`;
  boardEl.dataset.dist = String(Math.round(dist));
  boardEl.dataset.next = String(Math.round(nextGap()));
  boardEl.dataset.air = pen.hy > 0 ? '1' : '0';
  boardEl.dataset.hops = String(pen.hops);
}

// runs in every state: little animations that keep going
function animate(dt) {
  pen.squash = Math.max(0, pen.squash - dt * 5);
  pen.flap = Math.max(0.3, pen.flap - dt * 1.5);
  shake = Math.max(0, shake - dt * 3);
  for (const o of obstacles) {
    if (!o.fly) continue;
    o.vy += 900 * dt;
    o.x += o.vx * dt;
    o.oy += o.vy * dt;
    o.rot += dt * 7;
    o.alpha = Math.max(0, o.alpha - dt * 1.6);
  }
  for (const p of puffs) {
    p.wx += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  puffs = puffs.filter((p) => p.life > 0);
  if (end) end.t += dt;
}

// ---------- drawing ----------
function drawHills(off, base, amp, colour, cap) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, g.h);
  for (let x = 0; x <= g.w + 8; x += 8) {
    const wx = x + off;
    const y = base - (Math.sin(wx * 0.006) * 0.6 + Math.sin(wx * 0.0137 + 1.3) * 0.4 + 1) * amp;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(g.w, g.h);
  ctx.fill();
  if (cap) { // snowy caps along the ridge
    ctx.strokeStyle = cap;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = 0; x <= g.w + 8; x += 8) {
      const wx = x + off;
      const y = base - (Math.sin(wx * 0.006) * 0.6 + Math.sin(wx * 0.0137 + 1.3) * 0.4 + 1) * amp;
      if (x === 0) ctx.moveTo(x, y + 2); else ctx.lineTo(x, y + 2);
    }
    ctx.stroke();
  }
}

function drawTrees(off, base) {
  const step = 120;
  const i0 = Math.floor(off / step) - 1;
  for (let i = i0; i < i0 + g.w / step + 3; i++) {
    if (hash(i) < 0.35) continue;
    const x = i * step - off + hash(i + 9) * 60;
    const s = 0.7 + hash(i + 3) * 0.6;
    const y = base + 6 - hash(i + 5) * 14;
    ctx.fillStyle = '#9fdcc6';
    for (let k = 0; k < 3; k++) {
      const ty = y - k * 13 * s;
      const tw = (20 - k * 5) * s;
      ctx.beginPath(); ctx.moveTo(x - tw, ty); ctx.lineTo(x, ty - 20 * s); ctx.lineTo(x + tw, ty); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 5 * s, y - 40 * s); ctx.lineTo(x, y - 48 * s); ctx.lineTo(x + 5 * s, y - 40 * s); ctx.fill();
  }
}

function drawGround() {
  const gr = ctx.createLinearGradient(0, g.gy - 40, 0, g.h);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(1, '#e3eeff');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.moveTo(-10, groundY(-10));
  ctx.lineTo(g.w + 10, groundY(g.w + 10));
  ctx.lineTo(g.w + 10, g.h + 20);
  ctx.lineTo(-10, g.h + 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 185, 235, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-10, groundY(-10) + 1); ctx.lineTo(g.w + 10, groundY(g.w + 10) + 1); ctx.stroke();
  // soft streaks in the snow that rush past
  ctx.strokeStyle = 'rgba(170, 195, 240, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  const step = 70;
  const i0 = Math.floor(dist / step) - 2;
  for (let i = i0; i < i0 + g.w / step + 4; i++) {
    const sx = i * step - dist + g.penX + hash(i) * 40;
    const depth = 14 + hash(i + 2) * (g.h - g.gy - 40);
    const y = groundY(sx) + depth;
    const len = 10 + hash(i + 4) * 18;
    ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + len, y + len * SLOPE); ctx.stroke();
  }
}

function drawFlakes(dt, front) {
  const move = body.dataset.state === 'playing' ? config(level).speed : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = front ? 0 : 1; i < flakes.length; i += 2) {
    const f = flakes[i];
    if (!reduced) {
      f.y += (24 + f.z * 30) * dt;
      f.x += (Math.sin(f.y * 0.02 + f.ph) * 12 - move * 0.12 * f.z) * dt;
      if (f.y > g.h + 6) { f.y = -6; f.x = Math.random() * g.w; }
      if (f.x < -6) f.x = g.w + 6;
    }
    ctx.globalAlpha = front ? 0.95 : 0.65;
    ctx.beginPath(); ctx.arc(f.x, f.y, (front ? 2.2 : 1.4) * f.z + 0.6, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function draw(t, dt) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;
  const state = body.dataset.state;
  ctx.save();
  if (shake > 0 && !reduced) ctx.translate(Math.sin(t * 60) * 5 * shake, Math.cos(t * 47) * 3 * shake);

  // sky, a pale sun, distant hills (parallax)
  ctx.fillStyle = g.sky;
  ctx.fillRect(-10, -10, g.w + 20, g.gy + 20);
  const sun = ctx.createRadialGradient(g.w * 0.78, g.h * 0.2, 0, g.w * 0.78, g.h * 0.2, 90);
  sun.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 236, 190, 0.6)');
  sun.addColorStop(1, 'rgba(255, 236, 190, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(g.w * 0.78 - 90, g.h * 0.2 - 90, 180, 180);
  drawHills(dist * 0.08, g.h * 0.53, 58, '#ddd6ff', 'rgba(255,255,255,0.8)');
  drawHills(dist * 0.2 + 400, g.h * 0.63, 28, '#cde8ff', 'rgba(255,255,255,0.9)');
  drawTrees(dist * 0.32, g.h * 0.645);
  drawFlakes(dt, false);
  drawGround();

  // the igloo at the end of the run
  const iglooX = sxOf(length + IGLOO_AT);
  const glow = end ? clamp((end.t - 1.4) * 2, 0, 1) : 0;
  if (iglooX < g.w + IGLOO_R * 1.6) {
    ctx.fillStyle = '#ffffff'; // a flat snow drift for it to sit on
    ctx.beginPath(); ctx.ellipse(iglooX, groundY(iglooX) + 4, IGLOO_R * 1.5, 18, Math.atan(SLOPE), 0, TAU); ctx.fill();
    drawIgloo(ctx, iglooX, groundY(iglooX) + 6, IGLOO_R, { t, glow });
  }

  // fish
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px serif';
  for (const f of fishes) {
    if (f.got) continue;
    const sx = sxOf(f.x);
    if (sx < -30 || sx > g.w + 30) continue;
    const bob = reduced ? 0 : Math.sin(t * 4 + f.ph) * 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath(); ctx.arc(sx, groundY(sx) - f.h + bob, 17, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.fillText('🐟', sx, groundY(sx) - f.h + bob);
  }

  // obstacles
  for (const o of obstacles) {
    const sx = sxOf(o.x);
    if (sx < -60 || sx > g.w + 60 || o.alpha <= 0) continue;
    const gy = groundY(sx);
    if (o.kind === 'ball') {
      drawSnowball(ctx, sx, gy, o.r, -(dist / o.r) * 0.6);
    } else {
      ctx.save();
      ctx.globalAlpha = o.alpha;
      ctx.translate(sx, gy + o.oy);
      ctx.rotate(Math.atan(SLOPE) + o.rot);
      drawIceBlock(ctx, 0, 0, o.w, o.h);
      ctx.restore();
    }
  }

  // puffs + sparkles
  for (const p of puffs) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(sxOf(p.wx), p.y, p.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the penguin
  let px = g.penX;
  let waddle = null;
  let alpha = 1;
  if (end) { // waddle into the igloo, then disappear inside
    const doorX = iglooX - IGLOO_R * 0.65;
    const k = clamp(end.t / 1.3, 0, 1);
    px = g.penX + (doorX - g.penX) * k;
    waddle = end.t * 11;
    alpha = clamp(1 - (end.t - 1.15) / 0.45, 0, 1); // fades as it goes in the door
  }
  const blinkOff = pen.safe > 0 && Math.floor(t * 10) % 2 === 0;
  if (alpha > 0) {
    const gy = groundY(px);
    const lift = Math.min(1, pen.hy / 90);
    ctx.fillStyle = `rgba(110, 140, 210, ${0.25 * (1 - lift * 0.6)})`;
    ctx.beginPath(); ctx.ellipse(px + 6, gy + 2, PEN_R * (0.9 - lift * 0.35), 6, Math.atan(SLOPE), 0, TAU); ctx.fill();
    const tilt = end ? 0 : Math.atan(SLOPE) + (pen.hy > 0 ? clamp(-pen.vy / 2400, -0.2, 0.25) : 0);
    const sliding = !end && state === 'playing';
    drawPenguin(ctx, px, gy - pen.hy, PEN_R, {
      t, tilt, air: pen.hy > 0, flap: pen.flap, dizzy: state === 'level-failed',
      waddle, alpha: (blinkOff ? 0.3 : 1) * alpha,
      squash: pen.squash,
    });
    // a spray of snow behind its feet while it slides
    if (sliding && pen.hy === 0 && !reduced) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 4; i++) {
        const k = (t * 3 + i / 4) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath(); ctx.arc(px - 14 - k * 40, gy - 4 - Math.sin(k * 3) * 10, 3 + k * 3, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  // little hearts drift up from the door once it's home
  if (end && end.t > 1.5 && !reduced) {
    ctx.font = '18px serif';
    ctx.fillStyle = '#000';
    for (let i = 0; i < 3; i++) {
      const k = ((end.t - 1.5) * 0.6 + i / 3) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.fillText('💗', iglooX - IGLOO_R * 0.65 + Math.sin(k * 8 + i) * 10, groundY(iglooX) - IGLOO_R * 0.6 - k * 90);
    }
    ctx.globalAlpha = 1;
  }

  drawFlakes(dt, true);
  ctx.restore();
}

// ---------- menu hero: the penguin waving next to its igloo ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
const HW = 270;
const HH = 180;
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = HW * d;
  hero.height = HH * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, HW, HH);
  hctx.fillStyle = '#ffffff';
  hctx.beginPath(); hctx.ellipse(HW / 2, HH - 14, HW / 2 - 6, 22, 0, 0, TAU); hctx.fill();
  hctx.fillStyle = 'rgba(160, 185, 235, 0.25)';
  hctx.beginPath(); hctx.ellipse(HW / 2, HH - 6, HW / 2 - 30, 8, 0, 0, TAU); hctx.fill();
  drawIgloo(hctx, 196, HH - 16, 58, { t, glow: 0.3 });
  const hopY = reduced ? 0 : Math.max(0, Math.sin(t * 3)) * 10;
  drawPenguin(hctx, 78, HH - 16 - hopY, 34, { t, wave: true, flap: 0.6 });
  hctx.textAlign = 'center';
  hctx.textBaseline = 'middle';
  hctx.font = '24px serif';
  hctx.fillStyle = '#000';
  hctx.fillText('🐟', 130, 46 + (reduced ? 0 : Math.sin(t * 2.4) * 5));
  hctx.fillStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < 12; i++) {
    const x = (hash(i) * HW + (reduced ? 0 : Math.sin(t + i) * 6)) % HW;
    const y = (hash(i + 20) * HH + (reduced ? 0 : t * (14 + hash(i + 40) * 10))) % HH;
    hctx.beginPath(); hctx.arc(x, y, 1.5 + hash(i + 60) * 1.5, 0, TAU); hctx.fill();
  }
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (body.dataset.state === 'playing') update(dt);
  animate(dt);
  draw(t, dt);
  if (body.dataset.state === 'menu') drawHero(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap anywhere to hop, again in the air for a double hop ----------
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  hop();
});
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); hop(); }
});

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); layout(); });
lockZoom();
mountGameMenu('penguin-slide');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
