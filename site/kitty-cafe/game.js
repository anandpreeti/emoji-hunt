// Kitty Café: cats sit at your café counter, each dreaming of one treat (thought bubble) with
// a patience heart that slowly empties. Tap a treat button and it goes to the cat that wants
// it and has waited longest. Happy cats purr, leave a coin and go; a cat whose patience runs
// out leaves grumpy and costs one of the café's 3 hearts. Serve enough cats to clear the level;
// each cleared level adds a decoration to the café. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import {
  FURS, FUR_NAMES, COLLARS, drawCat, drawPaws, drawBubble, drawPatienceHeart, drawTinyHeart,
} from '/kitty-cafe/art.js';

const TREATS = ['🍩', '🥛', '🐟', '🧁', '🍪'];
const LEVELS = 5;
const CAFE_HEARTS = 3;
const SEATS = 3;
const DECOS = ['a little plant 🪴', 'party bunting 🎀', 'cosy lamps 💡', 'fairy lights ✨', 'a shiny sign 💖'];
const TAU = Math.PI * 2;

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#room');
const ctx = canvas.getContext('2d');
const cafeEl = $('#cafe');
const servedEl = $('#served');
const goalEl = $('#goal');
const levelEl = $('#level');
const treatsEl = $('#treats');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedMult = Math.max(0.1, Number(params.get('speed')) || 1); // tests: patience drain + arrivals
const goalOverride = Number(params.get('goal')) || null; // tests: cats to serve
const patienceOverride = Number(params.get('patience')) || null; // tests: seconds of patience

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('kc.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  bell: () => { tone(note(19), 0.25, 'sine', 0.05); tone(note(24), 0.35, 'sine', 0.04, 0.08); },
  serve: () => [0, 4, 7].forEach((s, i) => tone(note(s + 7), 0.14, 'triangle', 0.09, i * 0.05)),
  purr: () => { for (let i = 0; i < 6; i++) tone(70 + (i % 2) * 8, 0.12, 'triangle', 0.05, i * 0.12); },
  coin: () => { tone(note(24), 0.08, 'square', 0.03); tone(note(31), 0.2, 'triangle', 0.07, 0.07); },
  oops: () => { tone(330, 0.12, 'sine', 0.08); tone(262, 0.2, 'sine', 0.08, 0.1); },
  grumpy: () => { tone(220, 0.18, 'sawtooth', 0.03); tone(165, 0.3, 'triangle', 0.08, 0.12); },
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(note(s), 0.3, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ff9ec2', '#ffd36e', '#a8dcff', '#c7a6ff', '#9ff0c8', '#ffffff'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, cy: 0, R: 30, seatX: [] };
let level = 1;
let goal = 8;
let hearts = CAFE_HEARTS;
let served = 0;
let oops = 0;
let cats = [];
let flights = [];
let bits = []; // purr hearts, coins, sparkles
let spawnIn = 0;
let spawned = 0;
let treats = TREATS.slice(0, 3);
let decoBorn = {}; // decoration index -> time it appeared (for the pop-in)
let clock = 0;

const config = (n) => ({
  goal: [8, 10, 12, 14, 16][n - 1],
  treats: [3, 4, 5, 5, 5][n - 1],
  patience: patienceOverride ?? [16, 14, 12.5, 11, 10][n - 1],
  every: [3.0, 2.7, 2.4, 2.2, 2.0][n - 1] / speedMult,
});

const setState = (s) => {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
};

function layout() {
  const r = boardEl.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, r.width * d);
  canvas.height = Math.max(1, r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  g.w = r.width;
  g.h = r.height;
  g.R = clamp(r.width * 0.092, 26, 40);
  g.cy = clamp(r.height * 0.7, g.R * 6.2, r.height - g.R * 2.2);
  g.seatX = [r.width * 0.18, r.width * 0.5, r.width * 0.82];
  for (const c of cats) if (c.phase !== 'enter' && c.phase !== 'leave') c.x = g.seatX[c.seat];
}
const headY = () => g.cy - g.R * 1.62;
const toScreen = (x, y) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + x, y: r.top + y }; };

// ---------- progress ----------
const starMap = () => store.read('stars', {});
const cleared = () => store.read('cleared', 0);
const unlocked = () => clamp(cleared() + 1, 1, LEVELS);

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
  $('#total').textContent = total ? `★ ${total} / ${LEVELS * 3}` : 'The café is opening 🐾';
}
function showMenu() { renderMenu(); setState('menu'); }

// ---------- HUD + hooks ----------
function renderHud(hit = false) {
  cafeEl.dataset.hearts = String(hearts);
  cafeEl.textContent = `${'❤️'.repeat(hearts)}${'🤍'.repeat(CAFE_HEARTS - hearts)}`;
  if (hit) replayClass(cafeEl, 'hurt');
  servedEl.textContent = String(served);
  goalEl.textContent = String(goal);
  boardEl.dataset.oops = String(oops);
}
function renderWants() {
  const wants = [];
  for (let i = 0; i < SEATS; i++) {
    const c = cats.find((k) => k.seat === i && k.phase === 'wait');
    wants.push(c ? c.want : '');
  }
  const v = wants.join(',');
  if (boardEl.dataset.wants !== v) boardEl.dataset.wants = v;
}
function renderTreats() {
  treatsEl.replaceChildren();
  for (const t of treats) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'treat';
    b.dataset.treat = t;
    b.setAttribute('aria-label', `Serve ${t}`);
    b.textContent = t;
    treatsEl.append(b);
  }
}

// ---------- level flow ----------
function startLevel(n) {
  sound.unlock();
  layout();
  level = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7919 + n) : Math.random;
  const cfg = config(n);
  goal = goalOverride ?? cfg.goal;
  treats = TREATS.slice(0, cfg.treats);
  hearts = CAFE_HEARTS;
  served = 0;
  oops = 0;
  cats = [];
  flights = [];
  bits = [];
  spawned = 0;
  spawnIn = 0.5 / speedMult; // the first cat comes straight away
  levelEl.textContent = `Level ${n}`;
  renderTreats();
  renderHud();
  renderWants();
  setState('playing');
}

function spawn() {
  const busy = new Set(cats.filter((c) => c.phase !== 'leave').map((c) => c.seat));
  const free = [0, 1, 2].filter((i) => !busy.has(i));
  if (!free.length) return false;
  const first = spawned === 0;
  const seat = first ? (free.includes(1) ? 1 : free[0]) : pick(free);
  // the first cat always wants 🍩; others try not to repeat an order already waiting
  let want = '🍩';
  if (!first) {
    const waiting = cats.filter((c) => c.phase === 'wait' || c.phase === 'enter').map((c) => c.want);
    want = pick(treats);
    if (waiting.includes(want)) want = pick(treats);
  }
  const fromLeft = seat === 0;
  const fur = first ? 'cream' : pick(FUR_NAMES);
  cats.push({
    seat, want, fur: FURS[fur], collar: pick(COLLARS),
    x: fromLeft ? -g.R * 2 : g.w + g.R * 2, phase: 'enter', timer: 0,
    patience: config(level).patience, max: config(level).patience, seatedAt: 0,
    twitch: [0, 0], twitchT: 0, twitchSide: 0, nextTwitch: 1 + rand() * 2.5,
    blinkPhase: rand() * 4, tail: rand() * TAU, pop: 0, exit: fromLeft ? -1 : 1, plate: null,
  });
  spawned += 1;
  return true;
}

function serve(treat, btn) {
  if (body.dataset.state !== 'playing') return;
  const waiting = cats.filter((c) => c.phase === 'wait' && c.want === treat).sort((a, b) => a.seatedAt - b.seatedAt);
  const br = btn.getBoundingClientRect();
  const r = boardEl.getBoundingClientRect();
  const from = { x: br.left + br.width / 2 - r.left, y: br.top + br.height / 2 - r.top };
  replayClass(btn, 'press');
  if (!waiting.length) {
    oops += 1;
    for (const c of cats) if (c.phase === 'wait') c.patience = Math.max(0.01, c.patience - c.max * 0.12);
    floatText(br.left + br.width / 2, br.top - 20, 'Nobody ordered that', 'bad');
    replayClass(btn, 'nope');
    sfx.oops();
    renderHud();
    return;
  }
  const cat = waiting[0];
  cat.phase = 'eat';
  cat.timer = 0;
  served += 1;
  flights.push({ emoji: treat, from, to: { x: cat.x, y: g.cy - g.R * 0.05 }, k: 0, cat });
  sfx.serve();
  renderHud();
  renderWants();
}

function catLands(f) {
  const cat = f.cat;
  cat.phase = 'happy';
  cat.timer = 1.4;
  cat.plate = { emoji: f.emoji, left: 1 };
  const p = toScreen(cat.x, headY() - g.R * 1.2);
  floatText(p.x, p.y, pick(['Purr~ 💕', 'Mrrp! 💕', 'Nyaa~ 💕'], Math.random), 'good');
  fx.burst(p.x, p.y + g.R, 16);
  sfx.purr();
}

function catGrumpy(cat) {
  cat.phase = 'grumpy';
  cat.grumpyLeave = true;
  cat.timer = 1.0;
  hearts -= 1;
  renderHud(true);
  replayClass(boardEl, 'oops');
  const p = toScreen(cat.x, headY() - g.R * 1.4);
  floatText(p.x, p.y, 'Hmph! 💔', 'bad');
  sfx.grumpy();
  if (hearts <= 0) levelFailed();
}

function levelComplete() {
  const stars = hearts >= 3 ? 3 : hearts === 2 ? 2 : 1;
  const map = starMap();
  const prev = map[level] || 0;
  if (stars > prev) { map[level] = stars; store.write('stars', map); }
  const newDeco = level > cleared();
  if (newDeco) { store.write('cleared', level); decoBorn[level - 1] = clock; }
  setState('level-complete');
  sfx.win();
  setTimeout(() => fx.shower(160), 300);
  const last = level === LEVELS;
  const n = level;
  overlay.show({
    kind: 'win',
    emoji: last ? '🏆' : '😻',
    title: last ? 'The cosiest café in town!' : `${goal} happy ${goal === 1 ? 'cat' : 'cats'}!`,
    stars,
    text: newDeco ? `New in the café: ${DECOS[n - 1]}` : `Level ${n} done${prev && stars > prev ? ' · new best!' : ''}`,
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
    emoji: '😿',
    title: 'Too many grumpy cats!',
    text: `${served} of ${goal} cats served. Try again?`,
    button: 'Try again',
    onButton: () => startLevel(n),
  });
}

// ---------- update ----------
function updateCat(c, dt) {
  // ear twitches + bubble pop
  c.nextTwitch -= dt;
  if (c.nextTwitch <= 0) { c.twitchT = 0.28; c.twitchSide = rand() < 0.5 ? 0 : 1; c.nextTwitch = 1.5 + rand() * 3; }
  c.twitchT = Math.max(0, c.twitchT - dt);
  c.twitch = [0, 0];
  if (c.twitchT > 0) c.twitch[c.twitchSide] = Math.sin((1 - c.twitchT / 0.28) * Math.PI);
  c.pop = c.phase === 'wait' ? Math.min(1, c.pop + dt * 4) : Math.max(0, c.pop - dt * 6);

  if (c.phase === 'enter') {
    const tx = g.seatX[c.seat];
    const d = tx - c.x;
    const step = (reduced ? 4000 : 520) * dt;
    if (Math.abs(d) <= step) {
      c.x = tx;
      c.phase = 'wait';
      c.seatedAt = clock;
      sfx.bell();
    } else c.x += Math.sign(d) * step;
  } else if (c.phase === 'wait') {
    c.patience -= dt * speedMult;
    if (c.patience <= 0) { c.patience = 0; catGrumpy(c); }
  } else if (c.phase === 'happy') {
    c.timer -= dt;
    if (c.plate) c.plate.left = Math.max(0, c.timer / 1.4 - 0.15);
    if (!reduced && Math.random() < dt * 7) {
      bits.push({ kind: 'heart', x: c.x + (Math.random() - 0.5) * g.R * 1.6, y: headY() - g.R * 0.6, vy: -40 - Math.random() * 30, life: 1.1, s: 4 + Math.random() * 4 });
    }
    if (c.timer <= 0) {
      c.plate = null;
      c.phase = 'leave';
      bits.push({ kind: 'coin', x: c.x + g.R * 0.9, y: g.cy - g.R * 1.2, vy: -120, ground: g.cy - g.R * 0.2, life: 1.8 });
      sfx.coin();
      const p = toScreen(c.x + g.R * 0.9, g.cy - g.R * 1.2);
      floatText(p.x, p.y - 10, '+1 🪙', 'good');
    }
  } else if (c.phase === 'grumpy') {
    c.timer -= dt;
    if (c.timer <= 0) c.phase = 'leave';
  } else if (c.phase === 'leave') {
    c.x += c.exit * (reduced ? 4000 : 460) * dt;
    if (c.x < -g.R * 3 || c.x > g.w + g.R * 3) c.gone = true;
  }
}

function update(dt) {
  spawnIn -= dt;
  const pending = cats.filter((c) => c.phase === 'enter' || c.phase === 'wait').length;
  if (spawnIn <= 0 && served + pending < goal) {
    spawnIn = spawn() ? config(level).every * (0.7 + rand() * 0.6) : 0.4 / speedMult;
  }
  for (const c of cats) {
    updateCat(c, dt);
    if (body.dataset.state !== 'playing') return;
  }
  cats = cats.filter((c) => !c.gone);

  for (const f of flights) {
    f.k += dt / 0.32;
    if (f.k >= 1) { f.done = true; catLands(f); }
  }
  flights = flights.filter((f) => !f.done);
  renderWants();

  if (served >= goal && !cats.some((c) => c.phase === 'eat' || c.phase === 'happy')) levelComplete();
}

function updateBits(dt) {
  for (const b of bits) {
    b.life -= dt;
    if (b.kind === 'heart') { b.y += b.vy * dt; b.x += Math.sin(b.life * 8) * 12 * dt; }
    if (b.kind === 'coin') {
      b.vy += 900 * dt;
      b.y += b.vy * dt;
      if (b.y > b.ground) { b.y = b.ground; b.vy = Math.abs(b.vy) > 60 ? -Math.abs(b.vy) * 0.4 : 0; }
    }
  }
  bits = bits.filter((b) => b.life > 0);
}

// ---------- drawing: the café ----------
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function ell(x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); }
const decoScale = (i) => {
  if (!(i in decoBorn) || reduced) return 1;
  const k = clamp((clock - decoBorn[i]) / 0.6, 0, 1);
  return k >= 1 ? 1 : 1 + Math.sin(k * Math.PI) * 0.35 - (1 - k) * 0.9;
};

function drawWall(t) {
  const { w, h, cy } = g;
  const wall = ctx.createLinearGradient(0, 0, 0, cy);
  wall.addColorStop(0, '#fff3ea');
  wall.addColorStop(1, '#ffe6ee');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, cy + 10);
  ctx.fillStyle = 'rgba(255, 190, 212, 0.22)'; // wallpaper stripes
  for (let x = 8; x < w; x += 36) ctx.fillRect(x, 0, 14, cy);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'; // tiny polka dots between stripes
  for (let y = 18; y < cy - 40; y += 34) for (let x = 29; x < w; x += 36) ell(x, y + ((x / 36) % 2) * 17, 2, 2);
  // wainscot rail behind the cats
  ctx.fillStyle = '#ffd3e2';
  ctx.fillRect(0, cy - g.R * 2.2, w, 6);

  // window with drifting clouds
  const wx = w * 0.05;
  const wy = h * 0.05;
  const ww = w * 0.27;
  const wh = Math.min(h * 0.2, cy * 0.3);
  ctx.fillStyle = '#fff';
  rrect(wx - 6, wy - 6, ww + 12, wh + 12, 18); ctx.fill();
  ctx.save();
  rrect(wx, wy, ww, wh, 13); ctx.clip();
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#bfe6ff');
  sky.addColorStop(1, '#ffeef6');
  ctx.fillStyle = sky;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 3; i++) {
    const cx = wx + ((i * 47 + t * (reduced ? 0 : 6)) % (ww + 60)) - 30;
    const cyy = wy + wh * (0.3 + i * 0.22);
    ell(cx, cyy, 14, 7); ell(cx + 10, cyy - 4, 9, 7); ell(cx - 9, cyy - 2, 7, 5);
  }
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.fillRect(wx + ww / 2 - 2.5, wy, 5, wh);
  ctx.fillRect(wx, wy + wh / 2 - 2.5, ww, 5);
  // curtains
  ctx.fillStyle = '#ffb6cf';
  for (const s of [0, 1]) {
    const x0 = s ? wx + ww + 6 : wx - 6;
    ctx.beginPath();
    ctx.moveTo(x0, wy - 8);
    ctx.lineTo(x0 + (s ? -ww * 0.22 : ww * 0.22), wy - 8);
    ctx.quadraticCurveTo(x0 + (s ? -ww * 0.05 : ww * 0.05), wy + wh * 0.5, x0 + (s ? -ww * 0.1 : ww * 0.1), wy + wh + 10);
    ctx.lineTo(x0, wy + wh + 10);
    ctx.fill();
  }
  ctx.fillStyle = '#ff9cc0';
  rrect(wx - 12, wy - 14, ww + 24, 9, 5); ctx.fill();

  // chalkboard menu
  const bx = w * 0.67;
  const by = h * 0.055;
  const bw = w * 0.28;
  const bh = Math.min(h * 0.19, cy * 0.29);
  ctx.fillStyle = '#f2c79f';
  rrect(bx - 5, by - 5, bw + 10, bh + 10, 12); ctx.fill();
  ctx.fillStyle = '#8fc4b2';
  rrect(bx, by, bw, bh, 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(bh * 0.17)}px ui-rounded, system-ui, sans-serif`;
  ctx.fillText('MENU', bx + bw / 2, by + bh * 0.2);
  ctx.fillStyle = '#000';
  const list = treats;
  const fs = Math.min(bw / (list.length > 3 ? 3.4 : 3.6), bh * 0.28);
  ctx.font = `${Math.round(fs)}px serif`;
  list.forEach((tr, i) => {
    const row = list.length > 3 && i >= 3 ? 1 : 0;
    const inRow = row ? list.length - 3 : Math.min(3, list.length);
    const col = row ? i - 3 : i;
    ctx.fillText(tr, bx + bw * ((col + 0.5) / inRow), by + bh * (row ? 0.78 : 0.5));
  });

  // shelf with jars
  const sx = w * 0.4;
  const sw = w * 0.2;
  const sy = wy + wh * 0.85;
  ctx.fillStyle = '#e9b48a';
  rrect(sx - 4, sy, sw + 8, 7, 3); ctx.fill();
  const jars = [['#ffd1e1', '#ff9cc0'], ['#d9f2ff', '#8fd0ff'], ['#fff1bf', '#ffcf5f']];
  jars.forEach(([glass, lid], i) => {
    const jx = sx + sw * (0.18 + i * 0.32);
    const jh = 22 + (i % 2) * 6;
    ctx.fillStyle = glass;
    rrect(jx - 9, sy - jh, 18, jh, 6); ctx.fill();
    ctx.fillStyle = lid;
    rrect(jx - 10, sy - jh - 5, 20, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    rrect(jx - 6, sy - jh + 4, 3, jh - 10, 2); ctx.fill();
  });

  const deco = cleared();
  // 2: bunting across the top
  if (deco >= 2) {
    const s = decoScale(1);
    ctx.save();
    ctx.globalAlpha = clamp(s, 0, 1);
    const cols = ['#ff9ec2', '#ffd36e', '#a8dcff', '#c7a6ff', '#9ff0c8'];
    const sag = 18;
    const y0 = 6;
    ctx.strokeStyle = '#e8a0b8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.quadraticCurveTo(w / 2, y0 + sag * 2, w, y0); ctx.stroke();
    const n = Math.round(w / 30);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = u * w;
      const y = y0 + sag * 2 * 2 * u * (1 - u);
      const sway = reduced ? 0 : Math.sin(t * 2 + i) * 0.08;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(sway);
      ctx.scale(s, s);
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.lineTo(0, 18); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  // 5: shiny cat-ear sign above the shelf
  if (deco >= 5) {
    const s = decoScale(4);
    const cx = w * 0.5;
    const cyy = wy + wh * 0.32;
    ctx.save();
    ctx.translate(cx, cyy);
    ctx.scale(s, s);
    const glow = reduced ? 0.5 : 0.5 + Math.sin(t * 3) * 0.2;
    ctx.shadowColor = `rgba(255, 120, 170, ${glow})`;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff9ec2';
    ctx.beginPath(); ctx.moveTo(-w * 0.09, -10); ctx.lineTo(-w * 0.065, -26); ctx.lineTo(-w * 0.035, -12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.09, -10); ctx.lineTo(w * 0.065, -26); ctx.lineTo(w * 0.035, -12); ctx.fill();
    rrect(-w * 0.11, -14, w * 0.22, 30, 14); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.round(Math.min(13, w * 0.034))}px ui-rounded, system-ui, sans-serif`;
    ctx.fillText('Kitty Café ♥', 0, 1);
    ctx.restore();
  }
  // 3: two cosy hanging lamps
  if (deco >= 3) {
    const s = decoScale(2);
    for (const lx of [w * 0.355, w * 0.645]) {
      const ly = wy + wh + 18;
      const swing = reduced ? 0 : Math.sin(t * 1.3 + lx) * 0.04;
      ctx.save();
      ctx.translate(lx, 0);
      ctx.rotate(swing);
      ctx.strokeStyle = '#d9a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, ly); ctx.stroke();
      ctx.translate(0, ly);
      ctx.scale(s, s);
      const glow = ctx.createRadialGradient(0, 10, 2, 0, 10, 60);
      glow.addColorStop(0, 'rgba(255, 230, 150, 0.55)');
      glow.addColorStop(1, 'rgba(255, 230, 150, 0)');
      ctx.fillStyle = glow;
      ell(0, 18, 60, 60);
      ctx.fillStyle = '#fff6c9';
      ell(0, 12, 7, 7);
      ctx.fillStyle = '#ffd36e';
      ctx.beginPath(); ctx.ellipse(0, 6, 20, 15, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ffbf3f';
      ctx.fillRect(-20, 5, 40, 3);
      ctx.restore();
    }
  }
}

function drawCounter(t) {
  const { w, h, cy, R } = g;
  const face = Math.min(h - cy - 10, R * 2.6);
  // floor
  ctx.fillStyle = '#fff0e2';
  ctx.fillRect(0, cy, w, h - cy);
  ctx.fillStyle = '#ffe1cf';
  const tile = 28;
  for (let row = 0, y = cy + face; y < h; y += tile, row++) for (let x = row % 2 ? 0 : tile; x < w; x += tile * 2) ctx.fillRect(x, y, tile, tile);
  // counter front with scalloped panels
  const fy = cy + 8;
  const grad = ctx.createLinearGradient(0, fy, 0, fy + face);
  grad.addColorStop(0, '#ffc3d6');
  grad.addColorStop(1, '#ffb0c8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, fy, w, face);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  const pw = w / 6;
  for (let i = 0; i < 6; i++) { rrect(i * pw + 7, fy + 12, pw - 14, face - 26, 10); ctx.fill(); }
  ctx.fillStyle = '#ffe9f0';
  for (let x = 0; x < w + 20; x += 20) { ctx.beginPath(); ctx.arc(x + 10, fy, 10, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = 'rgba(200, 90, 130, 0.18)';
  ctx.fillRect(0, fy + face - 6, w, 6);
  // counter top
  ctx.fillStyle = 'rgba(160, 80, 110, 0.15)';
  rrect(-10, cy - 3, w + 20, 14, 7); ctx.fill();
  ctx.fillStyle = '#fffaf4';
  rrect(-10, cy - 8, w + 20, 14, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, cy - 7, w, 2);

  const deco = cleared();
  // 4: fairy lights along the counter
  if (deco >= 4) {
    const s = decoScale(3);
    ctx.save();
    ctx.globalAlpha = clamp(s, 0, 1);
    ctx.strokeStyle = '#9bc79b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = fy + 18 + Math.sin(x / 26) * 6; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    const cols = ['#ffd36e', '#ff9ec2', '#a8dcff', '#c7a6ff', '#9ff0c8'];
    let i = 0;
    for (let x = 13; x < w; x += 26, i++) {
      const y = fy + 18 + Math.sin(x / 26) * 6 + 5;
      const on = reduced ? 1 : 0.55 + 0.45 * Math.sin(t * 3 + i * 1.7);
      ctx.fillStyle = cols[i % cols.length];
      ctx.globalAlpha = 0.3 * on * clamp(s, 0, 1);
      ell(x, y, 9, 9);
      ctx.globalAlpha = clamp(s, 0, 1);
      ell(x, y, 4, 5);
    }
    ctx.restore();
  }
  // 1: potted plant at the front corner
  if (deco >= 1) {
    const s = decoScale(0);
    const px = w * 0.07;
    const py = Math.min(h - 6, fy + face + 26);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(s, s);
    ctx.fillStyle = '#7fcf9a';
    const sway = reduced ? 0 : Math.sin(t * 1.5) * 0.05;
    for (const [a, l] of [[-0.6, 34], [-0.2, 44], [0.25, 40], [0.65, 30]]) {
      ctx.save();
      ctx.rotate(a + sway);
      ell(0, -l * 0.75 - 14, 9, l * 0.55);
      ctx.restore();
    }
    ctx.fillStyle = '#5fbf86';
    ctx.save(); ctx.rotate(-0.05 + sway); ell(0, -44, 6, 26); ctx.restore();
    ctx.fillStyle = '#ffb27f';
    ctx.beginPath(); ctx.moveTo(-17, -22); ctx.lineTo(17, -22); ctx.lineTo(12, 0); ctx.lineTo(-12, 0); ctx.fill();
    ctx.fillStyle = '#ff9a5f';
    rrect(-19, -26, 38, 8, 4); ctx.fill();
    ctx.restore();
  }
}

function catOpts(c, t) {
  const mood = c.phase === 'happy' ? 'happy' : c.phase === 'grumpy' ? 'grumpy' : (c.phase === 'leave' && c.grumpyLeave) ? 'grumpy' : 'wait';
  const blink = !reduced && ((t + c.blinkPhase) % 3.9) < 0.13;
  const worry = c.phase === 'wait' ? clamp(1 - c.patience / c.max / 0.35, 0, 1) : 0;
  return { fur: c.fur, collar: c.collar, t: t + c.tail, mood, worry, twitch: c.twitch, blink, tail: c.tail, purr: c.phase === 'happy' ? 1 : 0 };
}

function draw(t) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;
  const { R, cy } = g;
  drawWall(t);
  const hy = headY();
  const walkBob = (c) => (c.phase === 'enter' || c.phase === 'leave') && !reduced ? -Math.abs(Math.sin(c.x / 22)) * R * 0.35 : 0;
  for (const c of cats) drawCat(ctx, c.x, hy + walkBob(c), R, catOpts(c, t));
  drawCounter(t);
  for (const c of cats) {
    if (c.phase === 'enter' || c.phase === 'leave') continue;
    drawPaws(ctx, c.x, cy - 2, R, c.fur, c.phase === 'happy', t);
    if (c.plate) {
      ctx.fillStyle = '#fff';
      ell(c.x, cy - 3, R * 0.55, R * 0.14);
      ctx.fillStyle = 'rgba(255,160,190,0.5)';
      ell(c.x, cy - 3, R * 0.4, R * 0.08);
      const k = c.plate.left;
      if (k > 0) {
        ctx.save();
        ctx.translate(c.x, cy - R * 0.32);
        ctx.scale(0.4 + 0.6 * k, 0.4 + 0.6 * k);
        ctx.fillStyle = '#000';
        ctx.font = `${Math.round(R * 0.85)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.plate.emoji, 0, 0);
        ctx.restore();
      }
    }
  }
  // thought bubbles with the wanted treat + patience heart
  for (const c of cats) {
    if (c.pop <= 0.01) continue;
    const by = hy - R * 2.35;
    const pop = reduced ? 1 : c.pop < 1 ? 1 + Math.sin(c.pop * Math.PI) * 0.25 - (1 - c.pop) * 0.6 : 1;
    const bob = reduced ? 0 : Math.sin(t * 2 + c.tail) * 2;
    drawBubble(ctx, c.x, by + bob, R * 0.78, { pop, tailX: -R * 0.35, tailY: 0 });
    ctx.save();
    ctx.translate(c.x, by + bob - R * 0.02);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#000';
    ctx.font = `${Math.round(R * 0.95)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.want, 0, 0);
    ctx.restore();
    const fill = c.phase === 'wait' ? c.patience / c.max : 0;
    drawPatienceHeart(ctx, c.x + R * 0.8, by + bob + R * 0.62, R * 0.32 * pop, fill, t);
  }
  // treats in flight
  for (const f of flights) {
    const k = f.k;
    const x = f.from.x + (f.to.x - f.from.x) * k;
    const y = f.from.y + (f.to.y - f.from.y) * k - Math.sin(k * Math.PI) * R * 2.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(k * TAU * 0.6);
    ctx.fillStyle = '#000';
    ctx.font = `${Math.round(R * 1.05)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.emoji, 0, 0);
    ctx.restore();
  }
  // purr hearts + coins
  for (const b of bits) {
    ctx.save();
    ctx.globalAlpha = clamp(b.life * 1.5, 0, 1);
    if (b.kind === 'heart') drawTinyHeart(ctx, b.x, b.y, b.s, '#ff8fb8');
    else {
      ctx.fillStyle = '#000';
      ctx.font = `${Math.round(R * 0.7)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🪙', b.x, b.y);
      if (!reduced && b.vy === 0) {
        ctx.fillStyle = '#fff6c0';
        const tw = Math.sin(b.life * 12);
        drawSparkle(b.x + R * 0.3, b.y - R * 0.3, 4 + tw * 2);
      }
    }
    ctx.restore();
  }
}
function drawSparkle(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.3, y - s * 0.3); ctx.lineTo(x + s, y); ctx.lineTo(x + s * 0.3, y + s * 0.3);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.3, y + s * 0.3); ctx.lineTo(x - s, y); ctx.lineTo(x - s * 0.3, y - s * 0.3);
  ctx.fill();
}

// ---------- menu hero: two cats at a tiny counter ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 260 * d;
  hero.height = 190 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
const heroTwitch = [0, 0];
function drawHero(t) {
  hctx.clearRect(0, 0, 260, 190);
  const tw = reduced ? 0 : Math.max(0, Math.sin(t * 2.2) - 0.92) * 12;
  heroTwitch[0] = clamp(tw, 0, 1);
  const blink = !reduced && (t % 3.6) < 0.13;
  drawCat(hctx, 86, 108, 34, { fur: FURS.cream, collar: '#ff8fb8', t, twitch: heroTwitch, blink });
  drawCat(hctx, 190, 116, 26, { fur: FURS.lilac, collar: '#7fd0ff', t: t + 2, mood: 'happy', purr: 0.4, tail: 2 });
  // counter
  hctx.fillStyle = '#ffc3d6';
  hctx.beginPath(); hctx.roundRect(10, 162, 240, 26, 10); hctx.fill();
  hctx.fillStyle = '#fffaf4';
  hctx.beginPath(); hctx.roundRect(4, 156, 252, 12, 6); hctx.fill();
  drawPaws(hctx, 86, 158, 34, FURS.cream);
  drawPaws(hctx, 190, 158, 26, FURS.lilac, true, t);
  // bubble with a donut + patience heart
  const bob = reduced ? 0 : Math.sin(t * 2) * 2;
  drawBubble(hctx, 50, 30 + bob, 22, { tailX: 10, tailY: 0 });
  hctx.fillStyle = '#000';
  hctx.font = '26px serif';
  hctx.textAlign = 'center';
  hctx.textBaseline = 'middle';
  hctx.fillText('🍩', 50, 30 + bob);
  drawPatienceHeart(hctx, 72, 48 + bob, 8, 0.7, t);
  for (let i = 0; i < 3; i++) {
    const k = ((t * 0.6 + i / 3) % 1);
    hctx.globalAlpha = reduced ? 1 : 1 - k;
    drawTinyHeart(hctx, 200 + Math.sin(k * 6 + i) * 10 + (i - 1) * 14, 70 - k * 50, 5, '#ff8fb8');
  }
  hctx.globalAlpha = 1;
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  const t = now / 1000;
  if (body.dataset.state === 'playing') update(dt);
  else if (body.dataset.state !== 'menu') for (const c of cats) if (c.phase === 'leave' || c.phase === 'happy') updateCat(c, dt);
  updateBits(dt);
  draw(t);
  if (body.dataset.state === 'menu') drawHero(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap a treat (instant on pointerdown); keys 1–5 also work ----------
treatsEl.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('[data-treat]');
  if (!btn) return;
  e.preventDefault();
  serve(btn.dataset.treat, btn);
});
document.addEventListener('keydown', (e) => {
  const i = Number(e.key) - 1;
  const btn = treatsEl.children[i];
  if (btn && body.dataset.state === 'playing') serve(btn.dataset.treat, btn);
});

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); layout(); });
lockZoom();
mountGameMenu('kitty-cafe');

layout();
setupHero();
renderMute();
renderTreats();
showMenu();
requestAnimationFrame(tick);
