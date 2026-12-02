// Emoji Hunt: all game logic. See CLAUDE.md for the test contract (DOM hooks).

// Look-alike families. Targets come from 3 different families; later levels fill
// the board with more decoys from those same families, so the eye has to work harder.
const GROUPS = [
  ['😀', '😃', '😄', '😁', '😆', '😊', '🙂', '😉', '😌', '😋'],
  ['🐱', '😺', '😸', '😻', '😼', '🐈'],
  ['🍊', '🍑', '🍎', '🍅', '🍒', '🍓', '🍐'],
  ['🍩', '🍪', '🧁', '🍰', '🎂', '🍫', '🍭'],
  ['🦊', '🐶', '🐻', '🐼', '🐨', '🐯', '🦁', '🐹'],
  ['🐙', '🦑', '🐠', '🐟', '🐡', '🐬', '🐳'],
  ['🌵', '🌴', '🌲', '🌳', '🍀', '🌿', '🌱'],
  ['🌙', '⭐', '🌟', '💫', '🪐', '🌠'],
  ['🎈', '🎉', '🎁', '🎀', '🎊', '🪅'],
  ['💖', '💗', '💓', '💞', '💕', '💘'],
  ['🚗', '🚕', '🚙', '🚌', '🚓', '🚑'],
  ['🦋', '🐝', '🐞', '🐛', '🐌', '🦗'],
];
const PRAISE = ['Nice!', 'Yes!', 'Got it!', 'Sharp eyes!', 'Boom!', 'Ooh!'];
const CONFETTI = ['#ff5f9e', '#ffb84d', '#5fd3ff', '#7cf0b0', '#b98bff', '#ffe066'];

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const targetsEl = $('#targets');
const levelEl = $('#level');
const timebar = $('#timebar');
const hud = $('#hud');
const hintBtn = $('#hint');
const muteBtn = $('#mute');

const seedParam = new URLSearchParams(location.search).get('seed');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- helpers ----------
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = Math.random; // seeded per level when ?seed= is present
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const store = {
  read(key, fallback) {
    try { const v = localStorage.getItem('eh.' + key); return v == null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  write(key, value) { try { localStorage.setItem('eh.' + key, JSON.stringify(value)); } catch { /* private mode */ } },
};

// ---------- sound (generated, no files) ----------
let ac = null;
let muted = store.read('muted', false);
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, when = 0) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}
const note = (semi, base = 523.25) => base * 2 ** (semi / 12);
const sfx = {
  find: (n) => [0, 4, 7].forEach((s, i) => tone(note(s + n * 2), 0.2, 'triangle', 0.12, i * 0.055)),
  miss: () => { tone(180, 0.16, 'sawtooth', 0.05); tone(140, 0.2, 'sawtooth', 0.05, 0.07); },
  tick: () => tone(1046, 0.05, 'square', 0.025),
  hint: () => [7, 12].forEach((s, i) => tone(note(s), 0.15, 'sine', 0.09, i * 0.08)),
  win: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(note(s), 0.32, 'triangle', 0.11, i * 0.085)),
  lose: () => [7, 3, 0, -5].forEach((s, i) => tone(note(s, 392), 0.28, 'sine', 0.1, i * 0.13)),
};
function renderMute() { muteBtn.textContent = muted ? '🔇' : '🔊'; }

// ---------- confetti ----------
const fx = $('#fx');
const ctx = fx.getContext('2d');
let parts = [];
function resizeFx() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  fx.width = innerWidth * d;
  fx.height = innerHeight * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
function burst(x, y, n = 28) {
  if (reduced) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 180 + Math.random() * 360;
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 220, g: 900,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 16, s: 6 + Math.random() * 6,
      c: pick(CONFETTI, Math.random), life: 0.9 + Math.random() * 0.6, rect: Math.random() < 0.6,
    });
  }
}
function shower(n = 140) {
  if (reduced) return;
  for (let i = 0; i < n; i++) {
    parts.push({
      x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.6,
      vx: (Math.random() - 0.5) * 80, vy: 120 + Math.random() * 200, g: 120,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 10, s: 7 + Math.random() * 7,
      c: pick(CONFETTI, Math.random), life: 3 + Math.random() * 1.5, rect: Math.random() < 0.7,
    });
  }
}
let fxDirty = false;
function drawFx(dt) {
  if (!parts.length && !fxDirty) return;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  fxDirty = parts.length > 0;
  parts = parts.filter((p) => (p.life -= dt) > 0);
  for (const p of parts) {
    p.vy += p.g * dt; p.vx *= 0.985;
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.r);
    ctx.fillStyle = p.c;
    if (p.rect) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.6, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
}

// ---------- feedback ----------
function floatText(x, y, text, kind) {
  const el = document.createElement('div');
  el.className = `float ${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.addEventListener('animationend', () => el.remove(), { once: true });
  document.body.append(el);
}
function flyTo(x, y, emoji, slot) {
  const c = document.createElement('div');
  c.className = 'fly';
  c.textContent = emoji;
  c.style.left = `${x}px`;
  c.style.top = `${y}px`;
  c.style.fontSize = `${game.size}px`;
  document.body.append(c);
  const to = slot.getBoundingClientRect();
  const dx = to.left + to.width / 2 - x;
  const dy = to.top + to.height / 2 - y;
  c.getBoundingClientRect(); // commit the start position before transitioning
  c.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${40 / game.size})`;
  const land = () => {
    if (!c.isConnected) return;
    c.remove();
    slot.classList.remove('land');
    void slot.offsetWidth;
    slot.classList.add('land');
  };
  c.addEventListener('transitionend', land, { once: true });
  setTimeout(land, 900);
}

// ---------- game ----------
const game = {
  level: 1, items: [], targets: [], found: 0,
  timeLeft: 0, timeTotal: 0, lastFind: 0, lastSecond: null,
  hintUsed: false, w: 0, h: 0, size: 40, hit: 48,
};
const byEl = new Map();
let nextAction = null;

function config(level) {
  return {
    count: Math.min(16 + level * 5, 84),
    time: Math.max(22, 36 - level),
    speed: Math.min(10 + level * 3, 44) * (reduced ? 0.2 : 1),
    lookalike: Math.min(0.15 + level * 0.08, 0.75),
  };
}
const setState = (s) => { body.dataset.state = s; };

function measure() {
  const r = boardEl.getBoundingClientRect();
  game.w = r.width;
  game.h = r.height;
}

// Mitchell's best-candidate: spreads emojis out evenly without looking like a grid.
function place(placed) {
  const maxX = Math.max(0, game.w - game.hit);
  const maxY = Math.max(0, game.h - game.hit);
  let best = null;
  let bestD = -1;
  for (let k = 0; k < 12; k++) {
    const c = { x: rand() * maxX, y: rand() * maxY };
    let d = Infinity;
    for (const p of placed) d = Math.min(d, (p.x - c.x) ** 2 + (p.y - c.y) ** 2);
    if (d > bestD) { bestD = d; best = c; }
  }
  return best;
}

function startLevel(level) {
  audio();
  game.level = level;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 9973 + level) : Math.random;
  const cfg = config(level);

  boardEl.replaceChildren();
  targetsEl.replaceChildren();
  byEl.clear();
  measure();

  const order = shuffle(GROUPS.map((_, i) => i));
  const targetGroups = order.slice(0, 3);
  const otherGroups = order.slice(3);
  game.targets = targetGroups.map((g) => pick(GROUPS[g]));
  const decoys = [];
  for (let k = 0; k < cfg.count - 3; k++) {
    const g = rand() < cfg.lookalike ? pick(targetGroups) : pick(otherGroups);
    decoys.push(pick(GROUPS[g].filter((e) => !game.targets.includes(e))));
  }
  const all = shuffle([...game.targets, ...decoys]);

  game.size = Math.round(clamp(Math.sqrt((game.w * game.h) / cfg.count) * 0.62, 30, 56));
  game.hit = Math.max(44, Math.round(game.size * 1.25));
  boardEl.style.setProperty('--size', `${game.size}px`);
  boardEl.style.setProperty('--hit', `${game.hit}px`);

  const placed = [];
  game.items = all.map((emoji, i) => {
    const pos = place(placed);
    placed.push(pos);
    const angle = rand() * Math.PI * 2;
    const speed = cfg.speed * (0.5 + rand());
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'e';
    el.dataset.emoji = emoji;
    el.setAttribute('aria-label', emoji);
    const g = document.createElement('span');
    g.className = 'g';
    g.textContent = emoji;
    g.style.animationDelay = `${Math.min(i * 10, 600)}ms`;
    el.append(g);
    boardEl.append(el);
    const item = { el, emoji, x: pos.x, y: pos.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, phase: rand() * 6.28 };
    byEl.set(el, item);
    return item;
  });

  for (const t of game.targets) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.dataset.target = t;
    slot.dataset.found = 'false';
    const s = document.createElement('span');
    s.textContent = t;
    slot.append(s);
    targetsEl.append(slot);
  }

  game.found = 0;
  game.timeTotal = game.timeLeft = cfg.time;
  game.lastFind = performance.now();
  game.lastSecond = null;
  game.hintUsed = false;
  hintBtn.disabled = false;
  hud.classList.remove('low');
  levelEl.textContent = `Level ${level}`;
  setState('playing');
}

function onFind(item) {
  item.done = true;
  game.found += 1;
  const slot = [...targetsEl.children].find((s) => s.dataset.target === item.emoji);
  slot.dataset.found = 'true';

  const r = item.el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  burst(cx, cy);
  flyTo(cx, cy, item.emoji, slot);
  item.el.remove();
  byEl.delete(item.el);
  game.items = game.items.filter((x) => x !== item);
  sfx.find(game.found);

  const now = performance.now();
  if (game.found < 3 && now - game.lastFind < 3000) {
    game.timeLeft = Math.min(game.timeTotal, game.timeLeft + 2);
    floatText(cx, cy - 20, 'Quick! +2s', 'good');
  } else {
    floatText(cx, cy - 20, pick(PRAISE, Math.random), 'good');
  }
  game.lastFind = now;
  if (game.found === 3) levelComplete();
}

function onMiss(item, e) {
  item.el.classList.remove('shake');
  void item.el.offsetWidth;
  item.el.classList.add('shake');
  game.timeLeft = Math.max(0, game.timeLeft - 2);
  const r = item.el.getBoundingClientRect();
  const x = e.clientX || r.left + r.width / 2;
  const y = e.clientY || r.top;
  floatText(x, y - 24, '−2s', 'bad');
  sfx.miss();
}

function showOverlay({ emoji, title, stars = 0, text, button, action }) {
  $('#ov-emoji').textContent = emoji;
  $('#ov-title').textContent = title;
  $('#ov-text').textContent = text;
  $('#next').textContent = button;
  const starsEl = $('#stars');
  starsEl.replaceChildren();
  if (stars) {
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.textContent = '★';
      if (i < stars) { s.className = 'on'; s.style.animationDelay = `${0.8 + i * 0.18}s`; }
      starsEl.append(s);
    }
  }
  nextAction = action;
}

function levelComplete() {
  const level = game.level;
  const frac = game.timeLeft / game.timeTotal;
  const stars = frac > 0.55 ? 3 : frac > 0.25 ? 2 : 1;
  const starMap = store.read('stars', {});
  const prev = starMap[level] || 0;
  if (stars > prev) { starMap[level] = stars; store.write('stars', starMap); }
  if (level + 1 > store.read('best', 1)) store.write('best', level + 1);

  setState('level-complete');
  sfx.win();
  setTimeout(() => shower(), 350);
  showOverlay({
    emoji: stars === 3 ? '🤩' : stars === 2 ? '🎉' : '😅',
    title: `Level ${level} done!`,
    stars,
    text: `${game.timeLeft.toFixed(1)}s left${prev && stars > prev ? ' · new best!' : ''}`,
    button: 'Next level',
    action: () => startLevel(level + 1),
  });
}

function timeUp() {
  game.timeLeft = 0;
  for (const it of game.items) if (game.targets.includes(it.emoji)) it.el.classList.add('reveal');
  setState('game-over');
  sfx.lose();
  const level = game.level;
  showOverlay({
    emoji: '⏰',
    title: "Time's up!",
    text: `You found ${game.found} of 3. Try again?`,
    button: 'Try again',
    action: () => startLevel(level),
  });
}

function useHint() {
  if (game.hintUsed || body.dataset.state !== 'playing') return;
  const left = game.items.filter((it) => game.targets.includes(it.emoji));
  if (!left.length) return;
  const it = pick(left, Math.random);
  it.el.classList.add('hinted');
  setTimeout(() => it.el.classList.remove('hinted'), 2600);
  game.hintUsed = true;
  hintBtn.disabled = true;
  sfx.hint();
}

// ---------- menu ----------
function renderMenu() {
  const best = store.read('best', 1);
  const stars = Object.values(store.read('stars', {})).reduce((a, b) => a + b, 0);
  const cont = $('#continue');
  cont.hidden = best <= 1;
  cont.textContent = `Continue · Level ${best}`;
  $('#best').textContent = stars ? `★ ${stars} stars collected` : '';
}
function showMenu() {
  renderMenu();
  setState('menu');
}
function seedFloaties() {
  const box = $('.floaties');
  const pool = GROUPS.flat();
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('span');
    s.textContent = pick(pool, Math.random);
    s.style.left = `${Math.random() * 92}%`;
    s.style.fontSize = `${24 + Math.random() * 26}px`;
    const dur = 9 + Math.random() * 9;
    s.style.animationDuration = `${dur}s`;
    s.style.animationDelay = `${-Math.random() * dur}s`;
    box.append(s);
  }
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const state = body.dataset.state;

  if (state === 'playing') {
    game.timeLeft -= dt;
    const sec = Math.ceil(game.timeLeft);
    if (sec <= 5 && sec > 0 && sec !== game.lastSecond) { game.lastSecond = sec; hud.classList.add('low'); sfx.tick(); }
    if (game.timeLeft <= 0) timeUp();
  }
  timebar.style.transform = `scaleX(${clamp(game.timeLeft / (game.timeTotal || 1), 0, 1)})`;

  if (state !== 'menu') {
    const maxX = Math.max(0, game.w - game.hit);
    const maxY = Math.max(0, game.h - game.hit);
    const slow = state === 'playing' ? 1 : 0.35;
    for (const it of game.items) {
      it.x += it.vx * dt * slow;
      it.y += it.vy * dt * slow;
      if (it.x < 0) { it.x = 0; it.vx = Math.abs(it.vx); } else if (it.x > maxX) { it.x = maxX; it.vx = -Math.abs(it.vx); }
      if (it.y < 0) { it.y = 0; it.vy = Math.abs(it.vy); } else if (it.y > maxY) { it.y = maxY; it.vy = -Math.abs(it.vy); }
      const wobble = reduced ? 0 : Math.sin(now / 650 + it.phase) * 9;
      it.el.style.transform = `translate3d(${it.x}px, ${it.y}px, 0) rotate(${wobble}deg)`;
    }
  }
  drawFx(dt);
  requestAnimationFrame(tick);
}

// ---------- wiring ----------
boardEl.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing') return;
  const el = e.target.closest && e.target.closest('.e');
  const item = el && byEl.get(el);
  if (!item || item.done) return;
  e.preventDefault();
  if (game.targets.includes(item.emoji)) onFind(item);
  else onMiss(item, e);
});
$('#start').addEventListener('click', () => startLevel(1));
$('#continue').addEventListener('click', () => startLevel(store.read('best', 1)));
$('#next').addEventListener('click', () => nextAction && nextAction());
$('#home').addEventListener('click', showMenu);
hintBtn.addEventListener('click', useHint);
muteBtn.addEventListener('click', () => { muted = !muted; store.write('muted', muted); renderMute(); });
document.addEventListener('gesturestart', (e) => e.preventDefault()); // no pinch zoom on iOS
document.addEventListener('dblclick', (e) => e.preventDefault());
window.addEventListener('resize', () => { resizeFx(); measure(); });

resizeFx();
renderMute();
seedFloaties();
showMenu();
requestAnimationFrame(tick);
