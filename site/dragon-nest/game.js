// Dragon Nest: lead your dragon around the meadow by touch. It eats the villains it touches
// and grows chubbier; every few villains it lays an egg in the nest. Eggs hatch into baby
// dragons that circle the nest and breathe little fireballs at villains. Villains want the
// nest: 3 hits and it's raided. Hatch enough babies to finish the level. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { drawDragon } from '/shared/dragon-art.js';

const VILLAINS = ['👾', '👻', '🦇', '🦂'];
const LEVELS = 5;
const NEST_HEARTS = 3;
const BABY_COLOURS = [
  { skin: '#9ff0c8', wing: '#ffd59e' }, // mint
  { skin: '#ffc49e', wing: '#ffe8a8' }, // peach
  { skin: '#a8dcff', wing: '#d9c8ff' }, // sky
  { skin: '#ffe98a', wing: '#ffc2e0' }, // lemon
];

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#meadow');
const ctx = canvas.getContext('2d');
const nestEl = $('#nest');
const babiesEl = $('#babies');
const goalEl = $('#goal');
const levelEl = $('#level');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedMult = Math.max(0.1, Number(params.get('speed')) || 1); // tests: ?speed=6
const eatPerEgg = Math.max(1, Number(params.get('eat')) || 4); // tests: ?eat=1
const hatchTime = Math.max(0.1, Number(params.get('hatch')) || 4); // tests: ?hatch=0.3
const allHunt = params.get('hunt') === '1'; // tests: every villain goes for the babies
const goalOverride = Number(params.get('goal')) || null; // tests: babies needed to finish

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('dn.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  chomp: (n) => { tone(note(n * 2, 392), 0.08, 'square', 0.04); tone(note(n * 2 + 7, 392), 0.12, 'triangle', 0.08, 0.06); },
  plop: () => { tone(520, 0.1, 'sine', 0.12); tone(330, 0.18, 'sine', 0.1, 0.08); },
  hatch: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(note(s + 5), 0.18, 'triangle', 0.09, i * 0.06)),
  puff: () => tone(note(12), 0.06, 'triangle', 0.035),
  ouch: () => { tone(240, 0.18, 'square', 0.04); tone(160, 0.3, 'sine', 0.1, 0.06); },
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.3, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ffd36e', '#ff9ccb', '#9ff0c8', '#a8dcff', '#ffffff'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, nx: 0, ny: 0, nestR: 42 };
const mom = { x: 0, y: 0, tx: 0, ty: 0, angle: 0, growth: 0, chomp: 0 };
let level = 1;
let goal = 2;
let hearts = NEST_HEARTS;
let villains = [];
let eggs = [];
let babies = [];
let sparks = [];
let spawnIn = 0;
let firstSpawned = false;
let firstSpawnedCount = 0;
let eaten = 0;
let lost = 0; // babies that fainted this level
let flash = 0;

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
  g.nx = r.width / 2;
  g.ny = r.height * 0.58;
  g.nestR = clamp(r.width * 0.11, 34, 48);
}

const config = (n) => ({
  goal: n + 1,
  hunters: n === 1 ? 0.15 : Math.min(0.6, 0.2 + n * 0.08), // share of villains that go for the babies
  every: Math.max(0.75, 2.5 - n * 0.3) / speedMult,
  speed: (30 + n * 7) * speedMult,
});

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
  $('#total').textContent = total ? `★ ${total} / ${LEVELS * 3}` : 'Start with level 1 🥚';
}
function showMenu() { renderMenu(); setState('menu'); }

// ---------- level flow ----------
function renderHud(hit = false) {
  nestEl.dataset.hearts = String(hearts);
  nestEl.textContent = `🪺 ${'❤️'.repeat(hearts)}${'🤍'.repeat(NEST_HEARTS - hearts)}`;
  if (hit) replayClass(nestEl, 'hurt');
  babiesEl.textContent = String(babies.length);
  goalEl.textContent = String(goal);
  boardEl.dataset.growth = String(mom.growth);
  boardEl.dataset.lost = String(lost);
}

function startLevel(n) {
  sound.unlock();
  layout();
  level = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 3571 + n) : Math.random;
  goal = goalOverride ?? config(n).goal;
  hearts = NEST_HEARTS;
  villains = [];
  eggs = [];
  babies = [];
  sparks = [];
  eaten = 0;
  lost = 0;
  flash = 0;
  firstSpawned = false;
  firstSpawnedCount = 0;
  spawnIn = 1 / speedMult;
  Object.assign(mom, { x: g.nx, y: g.ny - g.nestR * 2.2, angle: 0, growth: 0, chomp: 0 });
  mom.tx = mom.x;
  mom.ty = mom.y;
  levelEl.textContent = `Level ${n}`;
  renderHud();
  setState('playing');
}

function spawn() {
  const cfg = config(level);
  const angle = firstSpawned ? rand() * Math.PI * 2 : 0; // the first one always comes from the right
  firstSpawned = true;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const toX = ux > 0 ? (g.w - g.nx) / ux : ux < 0 ? -g.nx / ux : Infinity;
  const toY = uy > 0 ? (g.h - g.ny) / uy : uy < 0 ? -g.ny / uy : Infinity;
  const dist = Math.min(toX, toY) + 22;
  villains.push({
    x: g.nx + ux * dist, y: g.ny + uy * dist, emoji: pick(VILLAINS), r: 17,
    speed: cfg.speed * (0.85 + rand() * 0.3), phase: rand() * 6.28, hit: 0,
    hunter: allHunt || (firstSpawnedCount++ > 0 && rand() < cfg.hunters),
  });
  const v = villains[villains.length - 1];
  if (v.hunter) v.speed *= 1.25; // hunters are quicker
}

const momR = () => 22 + mom.growth * (14 / eatPerEgg);
const toScreen = (x, y) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + x, y: r.top + y }; };

function eat(v) {
  v.gone = true;
  eaten += 1;
  mom.growth += 1;
  mom.chomp = 0.3;
  const p = toScreen(v.x, v.y);
  fx.burst(p.x, p.y, 14);
  floatText(p.x, p.y - 20, pick(['Yum!', 'Chomp!', 'Nom!'], Math.random), 'good');
  sfx.chomp(mom.growth);
  if (mom.growth >= eatPerEgg) layEgg();
  renderHud();
}

function layEgg() {
  mom.growth = 0;
  const slot = eggs.length + babies.length;
  eggs.push({ x: g.nx + ((slot % 3) - 1) * g.nestR * 0.45, y: g.ny - g.nestR * 0.15, age: 0, colour: BABY_COLOURS[slot % BABY_COLOURS.length] });
  const p = toScreen(g.nx, g.ny - g.nestR * 0.3);
  floatText(p.x, p.y - 30, 'Plop! 🥚', 'good');
  sfx.plop();
}

function hatch(egg) {
  egg.gone = true;
  babies.push({ x: egg.x, y: egg.y, a: rand() * 6.28, colour: egg.colour, cool: 0.5, aim: 0, open: 0, hp: 2, flash: 0 });
  const p = toScreen(egg.x, egg.y);
  fx.burst(p.x, p.y, 40);
  floatText(p.x, p.y - 26, 'A baby! 🐣', 'good big');
  sfx.hatch();
  renderHud();
  if (babies.length >= goal) levelComplete();
}

function babyHit(b, v) {
  v.gone = true;
  b.hp -= 1;
  b.flash = 1;
  const p = toScreen(b.x, b.y);
  if (b.hp > 0) {
    floatText(p.x, p.y - 22, 'Ow! 🥺', 'bad');
    sfx.ouch();
    return;
  }
  babies = babies.filter((x) => x !== b);
  lost += 1;
  floatText(p.x, p.y - 22, 'Oh no! 💔', 'bad');
  fx.burst(p.x, p.y, 20);
  sfx.lose();
  replayClass(boardEl, 'ouch');
  renderHud();
}

function nestHit(v) {
  v.gone = true;
  hearts -= 1;
  flash = 1;
  renderHud(true);
  replayClass(boardEl, 'ouch');
  const p = toScreen(v.x, v.y);
  floatText(p.x, p.y - 12, 'Ouch! 💔', 'bad');
  sfx.ouch();
  if (hearts <= 0) levelFailed();
}

function levelComplete() {
  const stars = hearts >= 3 ? 3 : hearts === 2 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  if (level > store.read('cleared', 0)) store.write('cleared', level);
  setState('level-complete');
  sfx.win();
  setTimeout(() => fx.shower(160), 300);
  const last = level === LEVELS;
  const n = level;
  overlay.show({
    kind: 'win',
    emoji: last ? '🐉' : '🐣',
    title: last ? 'The dragon army is complete!' : `${goal} babies hatched!`,
    stars,
    text: last ? 'Every egg hatched. The nest is safe forever 💕' : `Level ${n} done${prev && stars > prev ? ' · new best!' : ''}`,
    button: last ? 'Back to the levels' : 'Next level',
    onButton: last ? showMenu : () => startLevel(n + 1),
  });
}

function levelFailed() {
  setState('level-failed');
  sfx.lose();
  const n = level;
  overlay.show({
    kind: 'lose',
    emoji: '🥺',
    title: 'The nest was raided!',
    text: `${babies.length} of ${goal} babies safe${lost ? ` · ${lost} lost` : ''}. Try again?`,
    button: 'Try again',
    onButton: () => startLevel(n),
  });
}

// ---------- update ----------
function update(dt, t) {
  flash = Math.max(0, flash - dt * 2.5);
  mom.chomp = Math.max(0, mom.chomp - dt);

  // mom glides toward the touched spot
  const dx = mom.tx - mom.x;
  const dy = mom.ty - mom.y;
  const d = Math.hypot(dx, dy);
  if (d > 2) {
    const step = Math.min(d, 240 * dt);
    mom.x += (dx / d) * step;
    mom.y += (dy / d) * step;
    if (Math.abs(dx) > 4) mom.angle = dx < 0 ? Math.PI : 0;
  }
  const R = momR();
  mom.x = clamp(mom.x, R, g.w - R);
  mom.y = clamp(mom.y, R, g.h - R);

  spawnIn -= dt;
  if (spawnIn <= 0) { spawn(); spawnIn = config(level).every; }

  for (const v of villains) {
    // Hunters go for the nearest baby (if there is one); everyone else goes for the nest.
    let goalX = g.nx;
    let goalY = g.ny;
    if (v.hunter && babies.length) {
      let best = Infinity;
      for (const b of babies) { const bd = Math.hypot(b.x - v.x, b.y - v.y); if (bd < best) { best = bd; goalX = b.x; goalY = b.y; } }
    }
    const vx = goalX - v.x;
    const vy = goalY - v.y;
    const vd = Math.hypot(vx, vy) || 1;
    const side = Math.sin(t * 3 + v.phase) * 14;
    v.x += (vx / vd) * v.speed * dt + (-vy / vd) * side * dt;
    v.y += (vy / vd) * v.speed * dt + (vx / vd) * side * dt;
    v.hit = Math.max(0, v.hit - dt * 4);
    if (Math.hypot(v.x - mom.x, v.y - mom.y) < R * 0.9 + v.r) { eat(v); continue; }
    const hurtBaby = babies.find((b) => Math.hypot(b.x - v.x, b.y - v.y) < 15 + v.r * 0.8);
    if (hurtBaby) { babyHit(hurtBaby, v); if (body.dataset.state !== 'playing') return; continue; }
    const chasingBaby = v.hunter && babies.length; // hunters walk past the nest to reach a baby
    if (!chasingBaby && Math.hypot(g.nx - v.x, g.ny - v.y) < g.nestR + v.r * 0.5) { nestHit(v); if (body.dataset.state !== 'playing') return; }
  }

  for (const egg of eggs) {
    egg.age += dt;
    if (egg.age >= hatchTime) { hatch(egg); if (body.dataset.state !== 'playing') return; }
  }
  eggs = eggs.filter((e) => !e.gone);

  // babies circle the nest and puff fire at the nearest villain in range
  babies.forEach((b, i) => {
    b.a += dt * 0.7;
    const ring = g.nestR * 1.9 + (i % 2) * g.nestR * 0.7;
    b.x = g.nx + Math.cos(b.a + i * 2.1) * ring;
    b.y = g.ny + Math.sin(b.a + i * 2.1) * ring * 0.6;
    b.cool -= dt;
    b.flash = Math.max(0, b.flash - dt * 2.5);
    b.open = Math.max(0, b.open - dt);
    let near = null;
    let nd = 120;
    for (const v of villains) {
      const dd = Math.hypot(v.x - b.x, v.y - b.y);
      if (!v.gone && dd < nd) { nd = dd; near = v; }
    }
    if (near && b.cool <= 0) {
      b.cool = 2;
      b.open = 0.2;
      b.aim = Math.atan2(near.y - b.y, near.x - b.x);
      const a = b.aim;
      sparks.push({ x: b.x, y: b.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 0.6 });
      sfx.puff();
    }
  });
  for (const s of sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    for (const v of villains) {
      if (!v.gone && Math.hypot(v.x - s.x, v.y - s.y) < v.r + 8) {
        v.gone = true;
        s.life = 0;
        const p = toScreen(v.x, v.y);
        fx.burst(p.x, p.y, 12);
        floatText(p.x, p.y - 16, 'Puff!', 'good');
      }
    }
  }
  sparks = sparks.filter((s) => s.life > 0);
  villains = villains.filter((v) => !v.gone);
}

// ---------- drawing ----------
function drawNest(t) {
  const { nx, ny, nestR: R } = g;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(nx, ny + R * 0.45, R * 2.2, R * 0.6, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = flash > 0 ? `rgb(${200 + 55 * flash},140,120)` : '#c99a6b';
  ctx.beginPath(); ctx.ellipse(nx, ny + R * 0.1, R * 1.25, R * 0.55, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#8f6440'; // the hollow inside the nest
  ctx.beginPath(); ctx.ellipse(nx, ny - R * 0.02, R * 0.98, R * 0.3, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#a97a4d';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) { // twigs
    const a = (i / 9) * Math.PI + 0.1;
    ctx.beginPath();
    ctx.moveTo(nx - Math.cos(a) * R * 1.2, ny + R * 0.05 + Math.sin(a) * R * 0.3);
    ctx.lineTo(nx - Math.cos(a + 0.6) * R * 0.9, ny + R * 0.35 + Math.sin(a) * R * 0.15);
    ctx.stroke();
  }
  // eggs, wobbling more as they get close to hatching
  for (const egg of eggs) {
    const k = egg.age / hatchTime;
    const wob = reduced ? 0 : Math.sin(t * (6 + k * 18)) * 0.25 * k;
    ctx.save();
    ctx.translate(egg.x, egg.y);
    ctx.rotate(wob);
    ctx.fillStyle = egg.colour.skin;
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.3, R * 0.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (const [sx, sy] of [[-0.1, -0.15], [0.12, 0.05], [-0.05, 0.2]]) { ctx.beginPath(); ctx.arc(sx * R, sy * R, R * 0.06, 0, 6.283); ctx.fill(); }
    if (k > 0.6) { // crack
      ctx.strokeStyle = '#6a4a3a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-R * 0.25, -R * 0.02); ctx.lineTo(-R * 0.1, -R * 0.12); ctx.lineTo(0, 0); ctx.lineTo(R * 0.12, -R * 0.12); ctx.lineTo(R * 0.25, -R * 0.02); ctx.stroke();
    }
    ctx.restore();
  }
  // the front rim of the nest, over the eggs
  ctx.fillStyle = '#b98757';
  ctx.beginPath(); ctx.ellipse(nx, ny + R * 0.3, R * 1.3, R * 0.38, 0, 0, Math.PI); ctx.fill();
}

function draw(t, dt) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;
  drawNest(t);

  // where mom is heading
  if (body.dataset.state === 'playing' && Math.hypot(mom.tx - mom.x, mom.ty - mom.y) > 6) {
    ctx.strokeStyle = 'rgba(255,127,184,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(mom.tx, mom.ty, 12 + 3 * Math.sin(t * 6), 0, 6.283); ctx.stroke();
  }

  // villains
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const v of villains) {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(reduced ? 0 : Math.sin(t * 8 + v.phase) * 0.15);
    ctx.fillStyle = 'rgba(80,40,110,0.18)';
    ctx.beginPath(); ctx.ellipse(0, v.r * 0.95, v.r * 0.7, v.r * 0.22, 0, 0, 6.283); ctx.fill();
    if (v.hunter && babies.length) { // hunters glow red: they're after the babies
      ctx.fillStyle = 'rgba(255,90,120,0.28)';
      ctx.beginPath(); ctx.arc(0, 0, v.r * 1.25, 0, 6.283); ctx.fill();
    }
    ctx.font = `${Math.round(v.r * 1.8)}px serif`;
    ctx.fillStyle = '#000';
    ctx.fillText(v.emoji, 0, 0);
    ctx.restore();
  }

  // babies + their fire puffs
  for (const b of babies) {
    drawDragon(ctx, b.x, b.y, 15, { angle: b.aim, t: t + b.a, open: b.open > 0, skin: b.colour.skin, wing: b.colour.wing, hurt: b.hp < 2 ? 0.5 : 0, flash: b.flash });
  }
  for (const s of sparks) {
    const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 10);
    gr.addColorStop(0, '#fffbe0');
    gr.addColorStop(0.5, '#ffb347');
    gr.addColorStop(1, 'rgba(255,127,184,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(s.x, s.y, 10, 0, 6.283); ctx.fill();
  }

  // mom, with a ring showing how close she is to the next egg
  const R = momR();
  if (body.dataset.state === 'playing' || body.dataset.state === 'level-complete') {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(mom.x, mom.y + R * 0.2, R * 1.45, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(mom.x, mom.y + R * 0.2, R * 1.45, -Math.PI / 2, -Math.PI / 2 + 6.283 * (mom.growth / eatPerEgg)); ctx.stroke();
  }
  drawDragon(ctx, mom.x, mom.y, R, { angle: mom.angle, t, open: mom.chomp > 0, fainted: body.dataset.state === 'level-failed' });
  void dt;
}

// ---------- menu hero: mom with an egg ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 240 * d;
  hero.height = 180 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, 240, 180);
  drawDragon(hctx, 100, 100, 42, { angle: 0, t });
  drawDragon(hctx, 196, 132, 16, { angle: Math.PI, t: t + 1, skin: '#9ff0c8', wing: '#ffd59e' });
  const wob = reduced ? 0 : Math.sin(t * 6) * 0.15;
  hctx.save();
  hctx.translate(170, 150);
  hctx.rotate(wob);
  hctx.fillStyle = '#ffc49e';
  hctx.beginPath(); hctx.ellipse(0, 0, 11, 14, 0, 0, 6.283); hctx.fill();
  hctx.fillStyle = 'rgba(255,255,255,0.7)';
  hctx.beginPath(); hctx.arc(-3, -4, 2.5, 0, 6.283); hctx.fill();
  hctx.restore();
}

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

// ---------- controls: touch where the dragon should go (hold and drag to lead it) ----------
let touching = false;
function aimAt(e) {
  const r = boardEl.getBoundingClientRect();
  mom.tx = clamp(e.clientX - r.left, 0, g.w);
  mom.ty = clamp(e.clientY - r.top, 0, g.h);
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

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); if (body.dataset.state !== 'playing') layout(); });
lockZoom();
mountGameMenu('dragon-nest');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
