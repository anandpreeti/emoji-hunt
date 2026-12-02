// Cake Stack: a cake layer slides back and forth above the cake. Tap to drop it. Whatever
// hangs over the edge is sliced off and tumbles away; the next layer is only as wide as what
// landed. A perfect drop keeps the full width (3 in a row grow it back a little). Miss the cake
// and the level is over. Stack enough layers and the candles come out. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { FLAVOURS, makeDeco, drawLayer, drawStand, drawCandle } from '/cake-stack/art.js';

const LEVELS = 5;
const GOALS = [8, 10, 12, 14, 16];
const LH = 30; // layer height
const GAP = 46; // how high the sliding layer hovers above the cake
const PERFECT = 6; // px: a drop this close counts as perfect
const GROW = 12; // px won back after 3 perfects in a row
const STAND = 32; // cake stand height under the plate

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#kitchen');
const ctx = canvas.getContext('2d');
const layersEl = $('#layers');
const goalEl = $('#goal');
const perfectsEl = $('#perfects');
const streakEl = $('#streak');
const levelEl = $('#level');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedRaw = params.get('speed');
const speedMult = speedRaw !== null && Number.isFinite(Number(speedRaw)) ? Math.max(0, Number(speedRaw)) : 1; // tests: ?speed=0 freezes it
const goalOverride = Number(params.get('goal')) || null; // tests: layers needed
// tests: ?drop=perfect | miss | <px>[,<px>…] forces where each drop lands (offset from the
// layer below); a list is used in order and its last value repeats.
const dropPlan = (params.get('drop') || '').split(',').filter(Boolean)
  .map((v) => (v === 'perfect' ? 0 : v === 'miss' ? 'miss' : Number(v)))
  .filter((v) => v === 'miss' || Number.isFinite(v));

let rand = Math.random;

const store = makeStore('cs.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  land: () => { tone(180, 0.12, 'sine', 0.14); tone(320, 0.08, 'triangle', 0.05, 0.02); },
  slice: () => { tone(900, 0.05, 'square', 0.025); tone(600, 0.1, 'triangle', 0.05, 0.03); },
  perfect: (n) => [0, 7, 12].forEach((s, i) => tone(note(s + Math.min(n, 8) * 2), 0.16, 'triangle', 0.08, i * 0.05)),
  grow: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s + 7), 0.14, 'sine', 0.07, i * 0.04)),
  pop: (i) => tone(note(i * 3 + 5), 0.1, 'sine', 0.1),
  win: () => [0, 0, 2, 0, 5, 4].forEach((s, i) => tone(note(s), 0.28, 'triangle', 0.1, i * 0.17)), // happy birthday!
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffc2d1', '#ffeec4', '#c9ecb0', '#cdd0ff', '#fff4a6', '#ffffff', '#ff8fbf'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, hudBottom: 80 };
const view = { cam: 0, s: 1, plateY: 0 };
const target = { cam: 0, s: 1, plateY: 0 };
let level = 1;
let goal = 8;
let baseW = 220;
let layers = []; // layers[0] = the base layer that starts on the plate
let slider = null;
let pieces = []; // sliced-off bits tumbling away
let crumbs = [];
let sparkles = [];
let perfects = 0;
let streak = 0;
let drops = 0; // drops so far this level (for the ?drop list)
let nextIn = 0; // seconds until the next sliding layer appears
let side = -1; // which side the next layer slides in from
let finale = null;
let lastFlavour = -1;

const setState = (s) => {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
};

function layout() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const r = boardEl.getBoundingClientRect();
  canvas.width = r.width * d;
  canvas.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  g.w = r.width;
  g.h = r.height;
  g.hudBottom = $('#hud').getBoundingClientRect().bottom || 80;
}
const playPlateY = () => g.h - Math.max(110, g.h * 0.16);
const config = (n) => ({ goal: GOALS[n - 1], speed: (150 + (n - 1) * 34) * speedMult });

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
  $('#total').textContent = total ? `★ ${total} / ${LEVELS * 3}` : 'Start with level 1 🍰';
}
function showMenu() { renderMenu(); setState('menu'); }

// ---------- level flow ----------
const top = () => layers[layers.length - 1];
const placed = () => layers.length - 1;

function renderHud() {
  layersEl.textContent = String(placed());
  goalEl.textContent = String(goal);
  perfectsEl.textContent = String(perfects);
  boardEl.dataset.width = String(Math.round(top().w));
  boardEl.dataset.perfects = String(perfects);
}

function newFlavour() {
  let i = Math.floor(rand() * FLAVOURS.length);
  if (i === lastFlavour) i = (i + 1 + Math.floor(rand() * (FLAVOURS.length - 1))) % FLAVOURS.length;
  lastFlavour = i;
  return FLAVOURS[i];
}
const makeLayer = (x, w, fl) => ({ x, w, fl, deco: makeDeco(w, Math.floor(rand() * 1e9)), drop: 0, vy: 0, flash: 0, squish: 0 });

function startLevel(n) {
  sound.unlock();
  layout();
  level = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7919 + n) : Math.random;
  goal = goalOverride ?? config(n).goal;
  baseW = clamp(g.w * 0.58, 170, 240);
  lastFlavour = -1;
  layers = [makeLayer(0, baseW, newFlavour())];
  pieces = [];
  crumbs = [];
  sparkles = [];
  perfects = 0;
  streak = 0;
  drops = 0;
  side = -1;
  finale = null;
  slider = null;
  nextIn = 0.35;
  boardEl.dataset.ready = '0';
  Object.assign(view, { cam: 0, s: 1, plateY: playPlateY() });
  Object.assign(target, view);
  levelEl.textContent = `Level ${n}`;
  renderHud();
  setState('playing');
}

const amplitude = (w) => clamp(w * 0.85, 100, g.w * 0.5);
function spawnSlider() {
  const w = top().w;
  const A = amplitude(w);
  slider = { ...makeLayer(side * A, w, newFlavour()), dir: -side, A };
  side = -side;
  boardEl.dataset.ready = '1';
}

const toScreen = (wx, wy) => ({ x: g.w / 2 + wx * view.s, y: view.plateY - (wy - view.cam) * view.s });

function nextForced() {
  if (!dropPlan.length) return null;
  return dropPlan[Math.min(drops, dropPlan.length - 1)];
}

function drop() {
  if (!slider || body.dataset.state !== 'playing') return;
  const below = top();
  const forced = nextForced();
  drops += 1;
  if (forced === 'miss') slider.x = below.x + (slider.x >= below.x ? 1 : -1) * (below.w + 40);
  else if (forced !== null) slider.x = below.x + forced;
  const diff = slider.x - below.x;
  const ad = Math.abs(diff);
  const s = slider;
  slider = null;
  boardEl.dataset.ready = '0';
  const fromY = placed() * LH + LH + GAP; // bottom of the slider, in world units

  if (ad >= below.w) { // missed the cake completely
    pieces.push({ x: s.x, y: fromY, w: s.w, fl: s.fl, deco: s.deco, vx: Math.sign(diff || 1) * 70, vy: 0, rot: 0, vr: Math.sign(diff || 1) * 2.2, alpha: 1, land: Infinity });
    return levelFailed();
  }

  let layer;
  if (ad <= PERFECT) {
    perfects += 1;
    streak += 1;
    let w = below.w;
    const grew = streak % 3 === 0 && w < baseW;
    if (grew) w = Math.min(baseW, w + GROW);
    layer = makeLayer(below.x, w, s.fl);
    layer.deco = w === s.w ? s.deco : makeDeco(w, Math.floor(rand() * 1e9));
    layer.perfect = { grew };
  } else {
    streak = 0;
    const w = below.w - ad;
    layer = makeLayer(below.x + diff / 2, w, s.fl);
    layer.deco = makeDeco(w, Math.floor(rand() * 1e9));
    const dir = Math.sign(diff);
    const px = below.x + dir * (below.w / 2 + ad / 2);
    const landY = placed() * LH + LH;
    pieces.push({ x: px, y: reduced ? landY : fromY, w: ad, fl: s.fl, deco: makeDeco(ad, Math.floor(rand() * 1e9)), vx: dir * (60 + rand() * 40), vy: 0, rot: 0, vr: dir * (2 + rand() * 2), alpha: 1, land: landY });
    layer.cut = { x: below.x + dir * below.w / 2, dir };
  }
  layer.drop = reduced ? 0 : GAP;
  layers.push(layer);
  if (reduced) landed(layer);
  renderHud();
  if (placed() >= goal) levelComplete();
  else nextIn = reduced ? 0.15 : 0.3;
}

// effects when a dropped layer touches the cake
function landed(layer) {
  layer.squish = 1;
  const y = (layers.indexOf(layer)) * LH;
  sfx.land();
  if (layer.cut) {
    sfx.slice();
    burstCrumbs(layer.cut.x, y + LH * 0.5, layer.cut.dir, layer.fl, 14);
  }
  if (layer.perfect) {
    layer.flash = 1;
    sfx.perfect(streak);
    for (let i = 0; i < (reduced ? 0 : 14); i++) {
      const a = (i / 14) * Math.PI * 2;
      sparkles.push({ x: layer.x + Math.cos(a) * layer.w * 0.55, y: y + LH * 0.5 + Math.sin(a) * LH * 0.8, vx: Math.cos(a) * 60, vy: Math.sin(a) * 50 + 30, life: 0.7, size: 4 + Math.random() * 4 });
    }
    const p = toScreen(layer.x, y + LH * 2);
    floatText(p.x, p.y - 10, streak > 1 ? `Perfect ×${streak}! ✨` : 'Perfect! ✨', 'good');
    replayClass(streakEl, 'pop');
    if (layer.perfect.grew) {
      setTimeout(() => { sfx.grow(); floatText(p.x, p.y - 44, 'Bigger! 🌟', 'good big'); }, 220);
    }
  }
}

function burstCrumbs(x, y, dir, fl, n) {
  if (reduced) return;
  const cols = [fl.sponge, fl.dark, '#fffdfb'];
  for (let i = 0; i < n; i++) {
    crumbs.push({ x: x + dir * Math.random() * 6, y: y + (Math.random() - 0.5) * LH, vx: dir * (40 + Math.random() * 140), vy: 60 + Math.random() * 160, r: 1.6 + Math.random() * 2.6, c: cols[i % 3], life: 0.9 + Math.random() * 0.5 });
  }
}

function levelComplete() {
  const ratio = perfects / goal;
  const stars = ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  if (level > store.read('cleared', 0)) store.write('cleared', level);
  setState('level-complete');
  const n = level;
  const last = n === LEVELS;
  const t = top();
  finale = { t: reduced ? 2 : -0.25, candles: clamp(Math.round(t.w / 34), 1, 5), cheered: false };
  overlay.show({
    kind: 'win',
    emoji: last ? '👑' : '🎂',
    title: last ? 'Master baker!' : 'Happy birthday!',
    stars,
    text: `${goal} layers · ${perfects} perfect${perfects === 1 ? '' : 's'}${prev && stars > prev ? ' · new best!' : ''}${last ? ' · the grandest cake ever 💕' : ''}`,
    button: last ? 'Back to the levels' : 'Next level',
    onButton: last ? showMenu : () => startLevel(n + 1),
  });
  frameCake();
}

function levelFailed() {
  setState('level-failed');
  streak = 0;
  replayClass(boardEl, 'oops');
  sfx.lose();
  const p = toScreen(top().x, placed() * LH + LH * 2.5);
  floatText(p.x, p.y, 'Oops! 🙈', 'bad');
  const n = level;
  overlay.show({
    kind: 'lose',
    emoji: '🥲',
    title: 'Splat!',
    text: `The layer missed the cake. ${placed()} of ${goal} layers stacked. Try again?`,
    button: 'Try again',
    onButton: () => startLevel(n),
  });
  frameCake();
}

// zoom out so the whole finished cake (and its candles) fits above the result card
function frameCake() {
  const card = $('#overlay .card');
  const cardTop = card && card.offsetTop > 0 ? card.offsetTop : g.h * 0.55;
  const hud = $('#hud');
  const topY = (body.dataset.state === 'level-complete' ? hud.offsetTop : g.hudBottom) + 52; // the HUD slides away on a win
  const bottom = cardTop - 18;
  const height = layers.length * LH + (finale ? 48 : 8) + STAND;
  const s = clamp((bottom - topY) / height, 0.3, 1);
  Object.assign(target, { s, cam: 0, plateY: bottom - STAND * s });
  if (reduced) Object.assign(view, target);
}

// ---------- update ----------
function updateSlider(dt) {
  if (!slider) {
    nextIn -= dt;
    if (nextIn <= 0 && body.dataset.state === 'playing') spawnSlider();
    return;
  }
  const speed = config(level).speed * (1 + placed() * 0.012);
  slider.x += slider.dir * speed * dt;
  if (slider.x > slider.A) { slider.x = slider.A; slider.dir = -1; }
  if (slider.x < -slider.A) { slider.x = -slider.A; slider.dir = 1; }
  boardEl.dataset.offset = String(Math.round(slider.x - top().x));
}

function animate(dt) {
  for (const l of layers) {
    if (l.drop > 0) {
      l.vy += 2600 * dt;
      l.drop -= l.vy * dt;
      if (l.drop <= 0) { l.drop = 0; landed(l); }
    }
    l.squish = Math.max(0, l.squish - dt * 5);
    l.flash = Math.max(0, l.flash - dt * 1.6);
  }
  for (const p of pieces) {
    if (!p.tumbling) {
      p.vy += 2600 * dt;
      p.y -= p.vy * dt;
      if (p.y <= p.land) { p.tumbling = true; p.vy = Math.min(p.vy, 260); }
    } else {
      p.vy = Math.min(p.vy + 1500 * dt, 800);
      p.y -= p.vy * dt;
      p.x += p.vx * dt;
      p.rot += p.vr * dt;
      if (reduced) p.alpha -= dt * 3;
    }
    if (view.plateY - (p.y - view.cam) * view.s > g.h + 120) p.alpha = 0;
  }
  pieces = pieces.filter((p) => p.alpha > 0);
  crumbs = crumbs.filter((c) => (c.life -= dt) > 0);
  for (const c of crumbs) { c.vy -= 700 * dt; c.x += c.vx * dt; c.y += c.vy * dt; }
  sparkles = sparkles.filter((s) => (s.life -= dt) > 0);
  for (const s of sparkles) { s.x += s.vx * dt; s.y += s.vy * dt; }

  if (body.dataset.state === 'playing') {
    const need = placed() * LH + LH + GAP + LH; // top of the slider
    target.cam = Math.max(0, need - (playPlateY() - g.h * 0.4));
    target.plateY = playPlateY();
    target.s = 1;
  }
  const k = reduced ? 1 : Math.min(1, dt * (finale ? 2.6 : 5));
  view.cam += (target.cam - view.cam) * k;
  view.s += (target.s - view.s) * k;
  view.plateY += (target.plateY - view.plateY) * k;

  if (finale) {
    const before = finale.t;
    finale.t += dt;
    for (let i = 0; i < finale.candles; i++) {
      const at = 0.2 + i * 0.18;
      if (before < at && finale.t >= at) sfx.pop(i);
    }
    const cheerAt = 0.3 + finale.candles * 0.18;
    if (!finale.cheered && finale.t >= cheerAt) {
      finale.cheered = true;
      sfx.win();
      fx.shower(170);
      const p = toScreen(0, layers.length * LH + 48);
      floatText(g.w / 2, Math.max($('#hud').offsetTop + 30, p.y - 26), 'Happy birthday! 🎂', 'good big');
    }
  }
}

// ---------- drawing ----------
let gingham = null;
function makeGingham() {
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const x = c.getContext('2d');
  x.fillStyle = '#fff4f7';
  x.fillRect(0, 0, 24, 24);
  x.fillStyle = 'rgba(255,150,190,0.32)';
  x.fillRect(0, 0, 12, 24);
  x.fillRect(0, 0, 24, 12);
  return ctx.createPattern(c, 'repeat');
}

const BUNTING = ['#ff9ec4', '#ffd36e', '#9fe0c0', '#a8d4ff', '#d4b8ff'];
function drawWindow(x, y, t) {
  const w = 118;
  const h = 136;
  ctx.save();
  ctx.fillStyle = 'rgba(190,120,150,0.12)';
  ctx.beginPath(); ctx.roundRect(x - 2, y + 6, w + 4, h + 4, 20); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 22); ctx.fill();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#bfe4ff');
  sky.addColorStop(1, '#f1f9ff');
  ctx.fillStyle = sky;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.save();
  ctx.clip();
  const drift = reduced ? 0 : (t * 6) % (w + 60);
  ctx.fillStyle = '#ffffff';
  for (const [cx, cy, r] of [[20, 40, 12], [80, 86, 10]]) {
    const xx = x + ((cx + drift) % (w + 60)) - 30;
    ctx.beginPath(); ctx.arc(xx, y + cy, r, 0, 6.283); ctx.arc(xx + r, y + cy - r * 0.5, r * 1.1, 0, 6.283); ctx.arc(xx + r * 2, y + cy, r * 0.9, 0, 6.283); ctx.fill();
  }
  ctx.fillStyle = '#c9ecb0'; // a hill
  ctx.beginPath(); ctx.ellipse(x + w * 0.6, y + h + 10, w * 0.7, 34, 0, 0, 6.283); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + w / 2 - 3, y, 6, h);
  ctx.fillRect(x, y + h / 2 - 3, w, 6);
  // sill + a tiny pot plant
  ctx.fillStyle = '#ffe2ec';
  ctx.beginPath(); ctx.roundRect(x - 14, y + h + 4, w + 28, 10, 5); ctx.fill();
  ctx.fillStyle = '#ffb49a';
  ctx.beginPath(); ctx.moveTo(x + 14, y + h - 12); ctx.lineTo(x + 34, y + h - 12); ctx.lineTo(x + 30, y + h + 4); ctx.lineTo(x + 18, y + h + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fd39a';
  for (const a of [-0.6, 0, 0.6]) { ctx.beginPath(); ctx.ellipse(x + 24 + a * 9, y + h - 20, 4, 9, a, 0, 6.283); ctx.fill(); }
  // curtains
  ctx.fillStyle = '#ffc2d8';
  for (const sgn of [-1, 1]) {
    const cx = sgn < 0 ? x - 10 : x + w + 10;
    ctx.beginPath();
    ctx.moveTo(cx - sgn * 0, y - 12);
    ctx.lineTo(cx + sgn * 26, y - 12);
    ctx.quadraticCurveTo(cx + sgn * 6, y + h * 0.45, cx + sgn * 14, y + h * 0.7);
    ctx.lineTo(cx - sgn * 4, y + h * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(x - 20, y - 18, w + 40, 9, 5); ctx.fill();
  ctx.restore();
}

function drawBunting(y, k) {
  const sag = 26;
  ctx.strokeStyle = 'rgba(180,120,150,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-10, y); ctx.quadraticCurveTo(g.w / 2, y + sag * 2, g.w + 10, y); ctx.stroke();
  const n = Math.ceil(g.w / 32) + 1;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const fx0 = -10 + (g.w + 20) * u;
    const fy = y + 2 * sag * 2 * u * (1 - u) * 0.5 * 2;
    ctx.fillStyle = BUNTING[(i + k) % BUNTING.length];
    ctx.beginPath(); ctx.moveTo(fx0 - 11, fy); ctx.lineTo(fx0 + 11, fy); ctx.lineTo(fx0, fy + 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(fx0, fy + 7, 2.2, 0, 6.283); ctx.fill();
  }
}

function drawKitchen(t) {
  const wall = ctx.createLinearGradient(0, 0, 0, g.h);
  wall.addColorStop(0, '#fff6ee');
  wall.addColorStop(1, '#ffe6ef');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, g.w, g.h);
  // polka-dot wallpaper, scrolling a little slower than the cake
  const p = view.cam * 0.35;
  ctx.fillStyle = 'rgba(255,160,195,0.22)';
  const step = 44;
  const first = Math.floor(-p / step) - 1;
  for (let row = first; row * step + p < g.h + step; row++) {
    const y = row * step + p;
    const off = (row & 1) ? step / 2 : 0;
    for (let x = off - step; x < g.w + step; x += step) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.283); ctx.fill(); }
  }
  // windows and bunting, one "scene" every 520px of height, alternating sides
  const pp = view.cam * 0.5;
  const T = 520;
  for (let k = 0; k < 40; k++) {
    const base = g.hudBottom + 34 + pp - k * T;
    if (base > g.h + 40) continue;
    if (base < -T) break;
    drawBunting(base, k);
    const wx = k % 2 === 0 ? g.w - 150 : 32;
    drawWindow(wx, base + 92, t);
  }
}

function drawTable() {
  const y = view.plateY + (STAND - 4 + view.cam) * view.s;
  if (y > g.h) return;
  if (!gingham) gingham = makeGingham();
  ctx.fillStyle = gingham;
  ctx.fillRect(0, y, g.w, g.h - y);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; // lace edge
  ctx.fillRect(0, y - 3, g.w, 6);
  for (let x = 0; x < g.w + 12; x += 12) { ctx.beginPath(); ctx.arc(x, y + 3, 6, 0, Math.PI); ctx.fill(); }
}

function draw(t) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;
  drawKitchen(t);
  drawTable();

  ctx.save();
  ctx.translate(g.w / 2, view.plateY);
  ctx.scale(view.s, view.s);
  ctx.translate(0, view.cam);
  // soft shadow + stand
  drawStand(ctx, 0, 0, baseW + 56);

  layers.forEach((l, i) => {
    const yb = -(i * LH + l.drop);
    const sq = reduced ? 0 : l.squish * 0.08;
    ctx.save();
    ctx.translate(l.x, yb);
    ctx.scale(1 + sq, 1 - sq);
    drawLayer(ctx, 0, 0, l.w, LH, l.fl, l.deco, { flash: l.flash });
    ctx.restore();
  });

  // candles on top, at the finish
  if (finale) {
    const tl = top();
    const ty = -(layers.length * LH) + 1;
    for (let i = 0; i < finale.candles; i++) {
      const at = 0.2 + i * 0.18;
      const pop = reduced ? 1 : clamp((finale.t - at) / 0.3, 0, 1);
      const span = Math.min(tl.w * 0.6, finale.candles * 26);
      const cx = tl.x + (finale.candles === 1 ? 0 : -span / 2 + (span * i) / (finale.candles - 1));
      drawCandle(ctx, cx, ty, i, pop, t, reduced);
    }
  }

  // the sliding layer, with a soft shadow on the cake below
  if (slider) {
    const sy = -(layers.length * LH + GAP) + (reduced ? 0 : Math.sin(t * 5) * 2);
    const tl = top();
    const a = Math.max(slider.x - slider.w / 2, tl.x - tl.w / 2);
    const b = Math.min(slider.x + slider.w / 2, tl.x + tl.w / 2);
    if (b - a > 4) {
      ctx.fillStyle = 'rgba(150,80,110,0.13)';
      ctx.beginPath(); ctx.ellipse((a + b) / 2, -(layers.length * LH) + 1, (b - a) * 0.45, 5, 0, 0, 6.283); ctx.fill();
    }
    drawLayer(ctx, slider.x, sy, slider.w, LH, slider.fl, slider.deco);
  }

  for (const p of pieces) {
    ctx.save();
    ctx.translate(p.x, -(p.y + LH / 2));
    ctx.rotate(p.rot);
    drawLayer(ctx, 0, LH / 2, p.w, LH, p.fl, p.deco, { alpha: clamp(p.alpha, 0, 1) });
    ctx.restore();
  }
  for (const c of crumbs) {
    ctx.globalAlpha = Math.min(1, c.life * 2);
    ctx.fillStyle = c.c;
    ctx.beginPath(); ctx.arc(c.x, -c.y, c.r, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const s of sparkles) {
    ctx.globalAlpha = Math.min(1, s.life * 2);
    star(ctx, s.x, -s.y, s.size, '#ffd36e');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function star(c, x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 ? r * 0.35 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

// ---------- menu hero: a little birthday cake ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
const heroCake = [
  { x: 0, w: 150, fl: FLAVOURS[1], deco: makeDeco(150, 11) },
  { x: -6, w: 132, fl: FLAVOURS[0], deco: makeDeco(132, 22) },
  { x: 2, w: 116, fl: FLAVOURS[2], deco: makeDeco(116, 33) },
  { x: 2, w: 100, fl: FLAVOURS[3], deco: makeDeco(100, 44) },
];
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 240 * d;
  hero.height = 190 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, 240, 190);
  const bob = reduced ? 0 : Math.sin(t * 2) * 3;
  hctx.save();
  hctx.translate(120, 150 + bob);
  drawStand(hctx, 0, 0, 190);
  heroCake.forEach((l, i) => drawLayer(hctx, l.x, -i * 26, l.w, 26, l.fl, l.deco));
  const ty = -heroCake.length * 26 + 1;
  [-26, 0, 26].forEach((x, i) => drawCandle(hctx, x + 2, ty, i, 1, t, reduced));
  hctx.restore();
  if (!reduced) {
    hctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3);
    star(hctx, 30, 50, 7, '#ffd36e');
    hctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + 2);
    star(hctx, 212, 84, 5, '#ff9ec4');
    hctx.globalAlpha = 1;
  }
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  const st = body.dataset.state;
  if (st === 'playing') updateSlider(dt);
  if (st !== 'menu') animate(dt);
  draw(t);
  if (st === 'menu') drawHero(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap anywhere to drop ----------
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  drop();
});
document.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && body.dataset.state === 'playing') { e.preventDefault(); drop(); }
});

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => {
  fx.resize();
  layout();
  if (body.dataset.state === 'level-complete') frameCake();
});
lockZoom();
mountGameMenu('cake-stack');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
