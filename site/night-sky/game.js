// Night Sky Seeker: things hide in a twilight sky. Each one slowly glows, then fades
// to almost invisible. Find the ones in the tray before the sun comes up.
// 10 nights, each harder; clear a night to unlock the next. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  flyTo, createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';

const THINGS = ['🌙', '🪐', '🚀', '🛸', '🦉', '🎈', '🪁', '🐋', '🦋', '🌈',
  '🦢', '👾', '🐉', '🧚', '🎐', '🏮', '🍄', '🦄', '🐙', '🌻'];
const NIGHTS = 10;
const SPARKLE = ['#fff6c9', '#ffd36e', '#ffffff', '#ffc0e0', '#c9b8ff'];
const PRAISE = ['Caught it!', 'There!', 'Twinkle!', 'Spotted!', 'Ooh!'];

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const targetsEl = $('#targets');
const nightEl = $('#night');
const timebar = $('#timebar');
const hud = $('#hud');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const timeOverride = params.get('time') ? Number(params.get('time')) : null; // tests: ?time=1

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const store = makeStore('ns.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  find: (n) => [0, 7, 12].forEach((s, i) => tone(note(s + n * 2, 659.25), 0.35, 'sine', 0.1, i * 0.07)),
  miss: () => tone(220, 0.25, 'sine', 0.06),
  tick: () => tone(1318, 0.06, 'sine', 0.03),
  win: () => [0, 4, 7, 11, 14].forEach((s, i) => tone(note(s), 0.5, 'sine', 0.09, i * 0.1)),
  lose: () => [12, 7, 4, 0].forEach((s, i) => tone(note(s, 392), 0.35, 'triangle', 0.08, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: SPARKLE, reduced });
const overlay = createOverlay();

const game = { night: 1, targets: [], things: [], found: 0, timeLeft: 0, timeTotal: 0, lastSecond: null, size: 40 };
const byEl = new Map();

function setState(s) {
  body.dataset.state = s;
  if (s === 'playing' || s === 'menu') overlay.hide();
}

function config(n) {
  return {
    targets: n < 4 ? 3 : n < 8 ? 4 : 5,
    decoys: 3 + n * 2,
    size: Math.round(44 - n * 1.8),
    hi: 0.85 - n * 0.035, // how bright a thing gets at its brightest
    lo: reduced ? 0.5 : 0.04, // how faint it gets
    time: timeOverride ?? 45 - n,
  };
}

// ---------- progress ----------
const starMap = () => store.read('stars', {});
const unlocked = () => clamp(store.read('cleared', 0) + 1, 1, NIGHTS);

function renderMenu() {
  const stars = starMap();
  const open = unlocked();
  const box = $('#nights');
  box.replaceChildren();
  for (let n = 1; n <= NIGHTS; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'night';
    b.dataset.night = String(n);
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
      b.addEventListener('click', () => startNight(n));
    }
    box.append(b);
  }
  const total = Object.values(stars).reduce((a, c) => a + c, 0);
  $('#total').textContent = total ? `★ ${total} / ${NIGHTS * 3}` : 'Start with night 1 ✨';
}
function showMenu() {
  renderMenu();
  body.classList.remove('dawn');
  setState('menu');
}

// ---------- building a night ----------
function startNight(n) {
  sound.unlock();
  game.night = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7907 + n) : Math.random;
  const cfg = config(n);
  boardEl.replaceChildren();
  targetsEl.replaceChildren();
  byEl.clear();
  body.classList.remove('dawn');

  const pool = shuffle([...THINGS]);
  game.targets = pool.slice(0, cfg.targets);
  const decoyPool = pool.slice(cfg.targets);
  const all = shuffle([...game.targets, ...Array.from({ length: cfg.decoys }, () => pick(decoyPool))]);

  const r = boardEl.getBoundingClientRect();
  game.size = cfg.size;
  const hit = Math.max(44, cfg.size + 10);
  boardEl.style.setProperty('--size', `${cfg.size}px`);
  boardEl.style.setProperty('--hit', `${hit}px`);
  const maxX = Math.max(0, r.width - hit);
  const maxY = Math.max(0, r.height - hit - 10);
  const placed = [];

  game.things = all.map((emoji) => {
    let best = null;
    let bestD = -1;
    for (let k = 0; k < 14; k++) {
      const c = { x: rand() * maxX, y: 10 + rand() * maxY };
      let d = Infinity;
      for (const p of placed) d = Math.min(d, (p.x - c.x) ** 2 + (p.y - c.y) ** 2);
      if (d > bestD) { bestD = d; best = c; }
    }
    placed.push(best);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 't';
    el.dataset.thing = emoji;
    el.setAttribute('aria-label', emoji);
    el.style.setProperty('--x', `${best.x}px`);
    el.style.setProperty('--y', `${best.y}px`);
    el.style.setProperty('--float', `${3 + rand() * 3}s`);
    const g = document.createElement('span');
    g.className = 'g';
    g.textContent = emoji;
    // Each thing has its own rhythm: brightness peaks at different moments.
    g.style.setProperty('--lo', String(cfg.lo));
    g.style.setProperty('--hi', String(cfg.hi * (0.8 + rand() * 0.2)));
    g.style.setProperty('--d', `${1.6 + rand() * 2.4}s`);
    g.style.setProperty('--dl', `${-rand() * 4}s`);
    el.append(g);
    boardEl.append(el);
    const thing = { el, emoji };
    byEl.set(el, thing);
    return thing;
  });

  targetsEl.dataset.count = String(game.targets.length);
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
  game.lastSecond = null;
  hud.classList.remove('low');
  nightEl.textContent = `Night ${n}`;
  setState('playing');
}

// ---------- finds and misses ----------
function onFind(thing) {
  thing.done = true;
  game.found += 1;
  const slot = [...targetsEl.children].find((s) => s.dataset.target === thing.emoji);
  slot.dataset.found = 'true';
  const r = thing.el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  fx.burst(cx, cy, 34);
  flyTo(cx, cy, thing.emoji, slot, game.size);
  thing.el.remove();
  byEl.delete(thing.el);
  game.things = game.things.filter((x) => x !== thing);
  floatText(cx, cy - 20, pick(PRAISE, Math.random), 'good');
  sfx.find(game.found);
  if (game.found === game.targets.length) nightCleared();
}

function onMiss(thing, e) {
  replayClass(thing.el, 'shake');
  game.timeLeft = Math.max(0, game.timeLeft - 3);
  const r = thing.el.getBoundingClientRect();
  floatText(e.clientX || r.left + r.width / 2, (e.clientY || r.top) - 24, '−3s', 'bad');
  sfx.miss();
}

function nightCleared() {
  const n = game.night;
  const frac = game.timeLeft / game.timeTotal;
  const stars = frac > 0.5 ? 3 : frac > 0.2 ? 2 : 1;
  const map = starMap();
  const prev = map[n] || 0;
  if (stars > prev) { map[n] = stars; store.write('stars', map); }
  if (n > store.read('cleared', 0)) store.write('cleared', n);

  setState('night-complete');
  sfx.win();
  setTimeout(() => fx.shower(160), 350);
  const last = n === NIGHTS;
  overlay.show({
    kind: 'win',
    emoji: last ? '🌌' : stars === 3 ? '🌟' : '✨',
    title: last ? 'You found everything!' : `Night ${n} cleared!`,
    stars,
    text: `${game.timeLeft.toFixed(1)}s before sunrise${prev && stars > prev ? ' · new best!' : ''}`,
    button: last ? 'Back to the nights' : 'Next night',
    onButton: last ? showMenu : () => startNight(n + 1),
  });
}

function sunrise() {
  game.timeLeft = 0;
  for (const t of game.things) if (game.targets.includes(t.emoji)) t.el.classList.add('reveal');
  setState('night-failed');
  sfx.lose();
  const n = game.night;
  overlay.show({
    kind: 'lose',
    emoji: '🌅',
    title: 'The sun came up!',
    text: `You found ${game.found} of ${game.targets.length}. The rest are glowing pink.`,
    button: 'Try again',
    onButton: () => startNight(n),
  });
}

// ---------- the twinkling sky (canvas) ----------
const sky = $('#sky');
const sctx = sky.getContext('2d');
let dots = [];
let shooting = null;
let nextShoot = 3;
function resizeSky() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  sky.width = innerWidth * d;
  sky.height = innerHeight * d;
  sctx.setTransform(d, 0, 0, d, 0, 0);
  dots = Array.from({ length: 150 }, () => ({
    x: Math.random() * innerWidth, y: Math.random() * innerHeight * 0.9,
    r: 0.5 + Math.random() * 1.5, sp: 0.6 + Math.random() * 2.2, ph: Math.random() * 6.28,
    gold: Math.random() < 0.25,
  }));
}
function drawSky(t, dt) {
  sctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const s of dots) {
    const a = reduced ? 0.7 : 0.25 + 0.75 * Math.abs(Math.sin(t * s.sp + s.ph));
    sctx.globalAlpha = a;
    sctx.fillStyle = s.gold ? '#fff1b8' : '#ffffff';
    sctx.beginPath();
    sctx.arc(s.x, s.y, s.r, 0, 6.283);
    sctx.fill();
  }
  if (reduced) return;
  nextShoot -= dt;
  if (!shooting && nextShoot <= 0) {
    shooting = { x: Math.random() * innerWidth * 0.7 + innerWidth * 0.3, y: Math.random() * innerHeight * 0.35, life: 1 };
    nextShoot = 4 + Math.random() * 6;
  }
  if (shooting) {
    shooting.life -= dt * 1.4;
    shooting.x -= 520 * dt;
    shooting.y += 260 * dt;
    const g = sctx.createLinearGradient(shooting.x, shooting.y, shooting.x + 90, shooting.y - 45);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.globalAlpha = Math.max(0, shooting.life);
    sctx.strokeStyle = g;
    sctx.lineWidth = 2;
    sctx.beginPath();
    sctx.moveTo(shooting.x, shooting.y);
    sctx.lineTo(shooting.x + 90, shooting.y - 45);
    sctx.stroke();
    if (shooting.life <= 0) shooting = null;
  }
  sctx.globalAlpha = 1;
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (body.dataset.state === 'playing') {
    game.timeLeft -= dt;
    const sec = Math.ceil(game.timeLeft);
    if (sec <= 8 && !body.classList.contains('dawn')) body.classList.add('dawn');
    if (sec <= 5 && sec > 0 && sec !== game.lastSecond) { game.lastSecond = sec; hud.classList.add('low'); sfx.tick(); }
    if (game.timeLeft <= 0) sunrise();
  }
  timebar.style.transform = `scaleX(${clamp(game.timeLeft / (game.timeTotal || 1), 0, 1)})`;
  drawSky(now / 1000, dt);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- wiring ----------
boardEl.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing') return;
  const el = e.target.closest && e.target.closest('.t');
  const thing = el && byEl.get(el);
  if (!thing || thing.done) return;
  e.preventDefault();
  if (game.targets.includes(thing.emoji)) onFind(thing);
  else onMiss(thing, e);
});
$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); resizeSky(); });
lockZoom();
mountGameMenu('night-sky');

resizeSky();
renderMute();
showMenu();
requestAnimationFrame(tick);
