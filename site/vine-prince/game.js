// Vine Prince: the prince climbs three magic vines on his own. Tap a vine and he jumps
// straight onto it, dodging the critters. Each chapter ends with something
// of the princess's at the top (slippers, necklace, ring) and the last one with the princess
// herself. See CLAUDE.md.
import {
  mulberry32, clamp, makeStore, createSound, createConfetti, floatText,
  createOverlay, replayClass, lockZoom, reducedMotion as reduced,
} from '/shared/kit.js';
import { mountGameMenu } from '/shared/games.js';
import { drawPrince, drawPrincess } from '/vine-prince/art.js';

const CHAPTERS = [
  { item: '🩰', name: 'slippers', title: 'Found her slippers!' },
  { item: '📿', name: 'necklace', title: 'Found her necklace!' },
  { item: '💍', name: 'ring', title: 'Found her ring!' },
  { item: '👑', name: 'princess', title: 'You found the princess!' },
];
const MAX_HEARTS = 3;

const $ = (s) => document.querySelector(s);
const body = document.body;
const boardEl = $('#board');
const canvas = $('#vines');
const ctx = canvas.getContext('2d');
const heartsEl = $('#hearts');
const chapterEl = $('#chapter');
const flowersEl = $('#flowers');
const timebar = $('#timebar');
const muteBtn = $('#mute');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const speedMult = Math.max(0.1, Number(params.get('speed')) || 1); // tests: ?speed=3
const lengthOverride = Number(params.get('length')) || null; // tests: ?length=300

let rand = Math.random;
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

const store = makeStore('vp.');
const sound = createSound(store);
const { tone, note } = sound;
const sfx = {
  hop: () => tone(note(7), 0.08, 'sine', 0.07),
  flower: (n) => tone(note((n % 8) + 12), 0.12, 'triangle', 0.08),
  heal: () => [0, 4, 7].forEach((s, i) => tone(note(s + 12), 0.15, 'sine', 0.08, i * 0.05)),
  bump: () => { tone(200, 0.16, 'square', 0.04); tone(140, 0.28, 'sine', 0.1, 0.05); },
  found: () => [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(note(s), 0.32, 'triangle', 0.1, i * 0.08)),
  lose: () => [7, 4, 0, -5].forEach((s, i) => tone(note(s, 392), 0.3, 'sine', 0.1, i * 0.14)),
};
const renderMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
const fx = createConfetti($('#fx'), { colors: ['#ff9ccb', '#ffd36e', '#7cf0b0', '#a8dcff', '#ffffff'], reduced });
const overlay = createOverlay();

const g = { w: 0, h: 0, lanes: [0, 0, 0], py: 0 };
let chapter = 1;
let length = 0;
let speed = 0;
let climbed = 0;
let hearts = MAX_HEARTS;
let flowers = 0;
let lane = 1;
let px = 0; // the prince's drawn x (glides between vines)
let hopT = 1; // 0→1 during a hop
let safe = 0; // seconds of blinking after a bump
let things = [];
let meeting = null; // the finale scene: { t, hearts: [], sparkles: [] } while it plays
const MEET_SCENE = 3.4; // seconds of scene before the card appears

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
  g.lanes = [r.width * 0.2, r.width * 0.5, r.width * 0.8];
  g.py = r.height * 0.72;
}

// World height H (px climbed) → screen y.
const screenY = (H) => g.py - (H - climbed);

// ---------- progress ----------
const store$ = {
  stars: () => store.read('stars', {}),
  found: () => store.read('found', {}),
};
const unlocked = () => clamp(store.read('cleared', 0) + 1, 1, CHAPTERS.length);

function renderMenu() {
  const stars = store$.stars();
  const found = store$.found();
  const open = unlocked();
  const box = $('#chapters');
  box.replaceChildren();
  CHAPTERS.forEach((c, i) => {
    const n = i + 1;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chap';
    b.dataset.chapter = String(n);
    b.dataset.found = String(Boolean(found[n]));
    const got = stars[n] || 0;
    const item = document.createElement('span');
    item.className = 'item';
    item.textContent = n > open ? '🔒' : c.item;
    const label = document.createElement('b');
    label.textContent = `Chapter ${n}`;
    const s = document.createElement('small');
    s.innerHTML = '★'.repeat(got) + `<span class="off">${'★'.repeat(3 - got)}</span>`;
    b.append(item, label, s);
    if (n > open) b.disabled = true;
    else {
      if (n === open && !got) b.classList.add('next');
      b.addEventListener('click', () => startChapter(n));
    }
    box.append(b);
  });
}
function showMenu() { meeting = null; renderMenu(); setState('menu'); }

// ---------- building a chapter ----------
function critterTypes(n) {
  const types = ['🐛', '🐌'];
  if (n >= 2) types.push('🕷️');
  if (n >= 3) types.push('🐝');
  return types;
}

function startChapter(n) {
  sound.unlock();
  layout();
  chapter = n;
  rand = seedParam !== null ? mulberry32(Number(seedParam) * 7577 + n) : Math.random;
  length = lengthOverride ?? 1500 + n * 450;
  speed = (75 + n * 12) * speedMult;
  climbed = 0;
  hearts = MAX_HEARTS;
  flowers = 0;
  lane = 1;
  px = g.lanes[1];
  hopT = 1;
  safe = 0;
  meeting = null;

  things = [];
  const gap = Math.max(110, 170 - n * 15);
  let first = true;
  for (let H = 420; H < length - 220; H += gap + rand() * 30) {
    const lanes = [0, 1, 2];
    const count = n >= 2 && rand() < 0.3 ? 2 : 1;
    const taken = [];
    for (let k = 0; k < count; k++) {
      // The very first critter always sits on the middle vine, where the prince starts.
      const l = first ? 1 : lanes.filter((x) => !taken.includes(x))[Math.floor(rand() * (3 - taken.length))];
      first = false;
      taken.push(l);
      const emoji = pick(critterTypes(n));
      things.push({ kind: 'critter', emoji, lane: l, H, x: g.lanes[l], phase: rand() * 6.28, dir: rand() < 0.5 ? -1 : 1 });
    }
    const free = lanes.filter((x) => !taken.includes(x));
    if (free.length && rand() < 0.55) {
      const l = free[Math.floor(rand() * free.length)];
      things.push({ kind: rand() < 0.06 ? 'heart' : 'flower', lane: l, H: H + gap / 2, x: g.lanes[l] });
    }
  }
  chapterEl.textContent = `Chapter ${n}`;
  renderHud();
  boardEl.dataset.lane = '1';
  setState('playing');
}

function renderHud(hit = false) {
  heartsEl.dataset.hearts = String(hearts);
  heartsEl.textContent = '❤️'.repeat(hearts) + '🤍'.repeat(MAX_HEARTS - hearts);
  if (hit) replayClass(heartsEl, 'hurt');
  flowersEl.textContent = String(flowers);
}

function jumpTo(next) {
  if (body.dataset.state !== 'playing') return;
  next = clamp(next, 0, 2);
  if (next === lane) return;
  lane = next;
  hopT = 0;
  boardEl.dataset.lane = String(lane);
  sfx.hop();
}

const toScreen = (x, y) => { const r = boardEl.getBoundingClientRect(); return { x: r.left + x, y: r.top + y }; };

function bump(t) {
  t.gone = true;
  hearts -= 1;
  safe = 1.2;
  renderHud(true);
  replayClass(boardEl, 'ouch');
  const p = toScreen(px, g.py);
  floatText(p.x, p.y - 40, 'Ouch!', 'bad');
  sfx.bump();
  if (hearts <= 0) chapterFailed();
}

function chapterComplete() {
  if (chapter === CHAPTERS.length && !meeting) { // the prince meets the princess: play the scene first
    meeting = { t: 0, hearts: [], sparkles: [], shown: false };
    setState('meeting');
    sfx.found();
    return;
  }
  const c = CHAPTERS[chapter - 1];
  const stars = hearts >= 3 ? 3 : hearts === 2 ? 2 : 1;
  const map = store$.stars();
  const prev = map[chapter] || 0;
  if (stars > prev) { map[chapter] = stars; store.write('stars', map); }
  const found = store$.found();
  found[chapter] = true;
  store.write('found', found);
  if (chapter > store.read('cleared', 0)) store.write('cleared', chapter);
  setState('chapter-complete');
  if (!meeting) sfx.found();
  setTimeout(() => fx.shower(chapter === CHAPTERS.length ? 220 : 140), 300);
  const last = chapter === CHAPTERS.length;
  const n = chapter;
  overlay.show({
    kind: 'win',
    emoji: last ? '💕' : c.item,
    title: c.title,
    stars,
    text: last ? 'Together at last 💕 Thank you for climbing!' : `${flowers} flower${flowers === 1 ? '' : 's'} picked on the way. Keep climbing!`,
    button: last ? 'Back to the chapters' : 'Next chapter',
    onButton: last ? showMenu : () => startChapter(n + 1),
  });
}

function chapterFailed() {
  setState('chapter-failed');
  sfx.lose();
  const n = chapter;
  overlay.show({
    kind: 'lose',
    emoji: '🥺',
    title: 'Oof, too many critters!',
    text: `You climbed ${Math.round((climbed / length) * 100)}% of the way. Try again?`,
    button: 'Try again',
    onButton: () => startChapter(n),
  });
}

// ---------- update ----------
function update(dt, t) {
  climbed += speed * dt;
  safe = Math.max(0, safe - dt);
  hopT = Math.min(1, hopT + dt / 0.18);
  px += (g.lanes[lane] - px) * Math.min(1, dt * 18);
  timebar.style.transform = `scaleX(${clamp(climbed / length, 0, 1)})`;

  for (const th of things) {
    if (th.gone) continue;
    if (th.kind === 'critter') {
      if (th.emoji === '🕷️' && !reduced) th.bob = Math.sin(t * 2.5 + th.phase) * 26;
      if (th.emoji === '🐝') { // bees drift across between the vines
        th.x += th.dir * 55 * dt;
        if (th.x < g.lanes[0]) { th.x = g.lanes[0]; th.dir = 1; }
        if (th.x > g.lanes[2]) { th.x = g.lanes[2]; th.dir = -1; }
      }
    }
    const y = screenY(th.H) + (th.bob || 0);
    if (Math.abs(y - g.py) < 30 && Math.abs(th.x - px) < 30) {
      if (th.kind === 'critter') { if (safe <= 0) { bump(th); if (body.dataset.state !== 'playing') return; } }
      else if (th.kind === 'flower') {
        th.gone = true;
        flowers += 1;
        renderHud();
        const p = toScreen(th.x, y);
        fx.burst(p.x, p.y, 10);
        sfx.flower(flowers);
      } else if (th.kind === 'heart') {
        th.gone = true;
        if (hearts < MAX_HEARTS) { hearts += 1; renderHud(); }
        const p = toScreen(th.x, y);
        floatText(p.x, p.y - 20, '💗 +1', 'good');
        sfx.heal();
      }
    }
  }
  if (climbed >= length) chapterComplete();
}

// ---------- drawing ----------
function drawVine(x, t, i, top) { // top = screen y where the vine ends (the goal)
  ctx.strokeStyle = '#5cbf7a';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const y0 = Math.max(-20, Math.floor(top));
  for (let y = y0; y <= g.h + 20; y += 12) {
    const H = climbed + (g.py - y);
    const wx = x + Math.sin(H / 70 + i * 2) * 8;
    if (y === y0) ctx.moveTo(wx, y); else ctx.lineTo(wx, y);
  }
  ctx.stroke();
  // leaves every 60px of height
  const start = Math.floor((climbed - (g.h - g.py) - 60) / 60) * 60;
  for (let H = start; H < climbed + g.py + 60; H += 60) {
    const y = screenY(H);
    if (y < top) continue;
    const wx = x + Math.sin(H / 70 + i * 2) * 8;
    const side = (Math.floor(H / 60) + i) % 2 ? 1 : -1;
    ctx.fillStyle = side > 0 ? '#7fdc9a' : '#69cf8a';
    ctx.save();
    ctx.translate(wx + side * 4, y);
    ctx.rotate(side * (0.7 + (reduced ? 0 : Math.sin(t * 2 + H) * 0.08)));
    ctx.beginPath(); ctx.ellipse(side * 10, 0, 11, 5.5, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    if ((Math.floor(H / 60) + i * 3) % 7 === 0) { // a tiny bud now and then
      ctx.fillStyle = '#ffb3d9';
      ctx.beginPath(); ctx.arc(wx - side * 9, y + 10, 4, 0, 6.283); ctx.fill();
    }
  }
}

function draw(t) {
  ctx.clearRect(0, 0, g.w, g.h);
  if (body.dataset.state === 'menu') return;

  // drifting clouds (move down slowly as he climbs)
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let k = 0; k < 4; k++) {
    const cy = ((climbed * 0.3 + k * 220) % (g.h + 120)) - 60;
    const cx = ((k * 137) % g.w) + Math.sin(t * 0.3 + k) * 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, 6.283); ctx.arc(cx + 22, cy + 4, 18, 0, 6.283); ctx.arc(cx - 22, cy + 6, 16, 0, 6.283);
    ctx.fill();
  }

  const vineTop = screenY(length + 20);
  g.lanes.forEach((x, i) => drawVine(x, t, i, vineTop));

  // the goal at the top: a cloud with the item (or the princess on her balcony)
  const gy = screenY(length + 40);
  if (gy > -120) {
    const c = CHAPTERS[chapter - 1];
    const last = chapter === CHAPTERS.length;
    ctx.fillStyle = last ? '#ffe3f0' : 'rgba(255,255,255,0.95)';
    if (last) { // a little castle balcony
      ctx.fillRect(g.w * 0.2, gy - 10, g.w * 0.6, 26);
      for (let k = 0; k < 6; k++) ctx.fillRect(g.w * 0.2 + k * (g.w * 0.6 / 5.5), gy - 26, 14, 18);
    } else {
      ctx.beginPath();
      ctx.arc(g.w / 2 - 50, gy + 6, 26, 0, 6.283); ctx.arc(g.w / 2, gy - 4, 34, 0, 6.283); ctx.arc(g.w / 2 + 50, gy + 6, 26, 0, 6.283);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(g.w / 2, gy - 30, 0, g.w / 2, gy - 30, 60);
    glow.addColorStop(0, 'rgba(255,225,120,0.8)');
    glow.addColorStop(1, 'rgba(255,225,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(g.w / 2, gy - 30, 60, 0, 6.283); ctx.fill();
    if (last) drawPrincess(ctx, g.w / 2, gy - 52, 84, { t });
    else {
      ctx.font = '46px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(c.item, g.w / 2, gy - 34 + (reduced ? 0 : Math.sin(t * 3) * 4));
    }
  }

  // critters, flowers, hearts
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const th of things) {
    if (th.gone) continue;
    const y = screenY(th.H) + (th.bob || 0);
    if (y < -40 || y > g.h + 40) continue;
    ctx.fillStyle = '#000';
    if (th.kind === 'critter') {
      if (th.emoji === '🕷️') { // its silk thread
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(th.x, y - 60); ctx.lineTo(th.x, y - 12); ctx.stroke();
      }
      ctx.save();
      ctx.translate(th.x, y);
      if (th.emoji === '🐝' && th.dir < 0) ctx.scale(-1, 1);
      ctx.rotate(reduced ? 0 : Math.sin(t * 6 + th.phase) * 0.12);
      ctx.font = '34px serif';
      ctx.fillStyle = '#000';
      ctx.fillText(th.emoji, 0, 0);
      ctx.restore();
    } else {
      const s = reduced ? 1 : 1 + Math.sin(t * 5 + th.H) * 0.1;
      ctx.font = `${Math.round(26 * s)}px serif`;
      ctx.fillText(th.kind === 'heart' ? '💗' : '🌸', th.x, y);
    }
  }

  // the prince, swaying as he climbs, hopping in an arc between vines
  const blink = safe > 0 && Math.floor(t * 12) % 2 === 0;
  if (!blink) {
    const arc = Math.sin(Math.PI * hopT) * 22;
    const failed = body.dataset.state === 'chapter-failed';
    ctx.save();
    ctx.translate(px, g.py - arc);
    ctx.rotate(failed ? 0.5 : reduced ? 0 : Math.sin(t * 4.5) * 0.05);
    drawPrince(ctx, 0, 0, 78, { t, climb: body.dataset.state === 'playing' && hopT >= 1, sad: failed });
    ctx.restore();
  }
}

// ---------- the meeting scene ----------
function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.5, y - s * 1.2, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.5, y - s * 1.2, x + s * 1.4, y - s * 0.2, x, y + s * 0.9);
}
function sparkle(c, x, y, s, rot) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.moveTo(0, -s); c.quadraticCurveTo(0, 0, s, 0); c.quadraticCurveTo(0, 0, 0, s);
  c.quadraticCurveTo(0, 0, -s, 0); c.quadraticCurveTo(0, 0, 0, -s);
  c.fill();
  c.restore();
}
function drawMeeting(t, dt) {
  const m = meeting;
  m.t += dt;
  const fade = clamp(m.t / 0.6, 0, 1);
  const { w, h } = g;

  // soft pink sky
  const bgGrad = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, Math.max(w, h) * 0.75);
  bgGrad.addColorStop(0, '#fff0f7');
  bgGrad.addColorStop(0.55, '#ffd1e6');
  bgGrad.addColorStop(1, '#ffb3d6');
  ctx.globalAlpha = fade;
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // the big glowing heart behind them
  const beat = reduced ? 1 : 1 + 0.06 * Math.sin(t * 5) + 0.03 * Math.sin(t * 10);
  const hs = Math.min(w, h) * 0.32 * beat * (0.6 + 0.4 * fade);
  ctx.save();
  ctx.shadowColor = 'rgba(255,120,180,0.8)';
  ctx.shadowBlur = 40;
  const hg = ctx.createLinearGradient(0, h * 0.45 - hs, 0, h * 0.45 + hs);
  hg.addColorStop(0, '#ffc2e0');
  hg.addColorStop(1, '#ff8cc0');
  ctx.fillStyle = hg;
  heartPath(ctx, w / 2, h * 0.42, hs);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(w / 2 - hs * 0.45, h * 0.42 - hs * 0.45, hs * 0.22, hs * 0.12, -0.6, 0, 6.283); ctx.fill();

  // little hearts floating up + sparkles twinkling
  if (!reduced && Math.random() < dt * 10) {
    m.hearts.push({ x: Math.random() * w, y: h + 20, s: 6 + Math.random() * 10, sp: 50 + Math.random() * 60, ph: Math.random() * 6.28, col: Math.random() < 0.5 ? '#ff8cc0' : '#ffb3d9' });
  }
  if (!reduced && Math.random() < dt * 14) {
    m.sparkles.push({ x: Math.random() * w, y: Math.random() * h * 0.85, life: 0.9, s: 4 + Math.random() * 7, rot: Math.random() * 6.28 });
  }
  m.hearts = m.hearts.filter((hh) => (hh.y -= hh.sp * dt) > -30);
  for (const hh of m.hearts) {
    ctx.fillStyle = hh.col;
    heartPath(ctx, hh.x + Math.sin(t * 2 + hh.ph) * 10, hh.y, hh.s);
    ctx.fill();
  }
  m.sparkles = m.sparkles.filter((sp) => (sp.life -= dt) > 0);
  for (const sp of m.sparkles) {
    ctx.globalAlpha = fade * Math.sin(Math.PI * (sp.life / 0.9));
    ctx.fillStyle = '#ffffff';
    sparkle(ctx, sp.x, sp.y, sp.s, sp.rot + t);
  }
  ctx.globalAlpha = fade;

  // the two of them: she's surprised first, then happy; he bounces
  const surprised = m.t < 1.9;
  const hop = reduced ? 0 : Math.abs(Math.sin(t * 6)) * 10;
  const S = Math.min(w * 0.36, 150);
  drawPrince(ctx, w * 0.32, h * 0.66 - hop, S, { t, climb: false });
  const jump = surprised && m.t < 0.5 && !reduced ? Math.sin((m.t / 0.5) * Math.PI) * 18 : 0;
  drawPrincess(ctx, w * 0.68, h * 0.64 - jump, S * 1.03, { t, surprised, wave: !surprised });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  if (surprised && m.t > 0.15) { // "!" pops above her head
    const pop = clamp((m.t - 0.15) / 0.2, 0, 1);
    ctx.font = `${Math.round(34 * (0.4 + 0.6 * pop) + (reduced ? 0 : Math.sin(t * 12) * 2))}px serif`;
    ctx.fillText('❗', w * 0.68 + S * 0.22, h * 0.64 - S * 0.62);
  }
  if (!surprised) { // a heart rises between them
    const k = clamp((m.t - 1.9) / 1.2, 0, 1);
    ctx.globalAlpha = fade * (1 - Math.max(0, k - 0.8) * 5);
    ctx.font = `${Math.round(30 + 14 * k)}px serif`;
    ctx.fillText('💕', w / 2, h * 0.5 - k * 60);
  }
  ctx.globalAlpha = 1;

  if (!m.shown && m.t >= MEET_SCENE) {
    m.shown = true;
    chapterComplete();
  }
}

// ---------- main loop ----------
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (body.dataset.state === 'playing') update(dt, t);
  draw(t);
  if (meeting && (body.dataset.state === 'meeting' || body.dataset.state === 'chapter-complete')) drawMeeting(t, dt);
  if (body.dataset.state === 'menu') drawHero(t);
  fx.draw(dt);
  requestAnimationFrame(tick);
}

// ---------- controls: tap a vine to jump onto it (arrow keys move one vine) ----------
document.addEventListener('pointerdown', (e) => {
  if (body.dataset.state !== 'playing' || e.target.closest('button, a, .sheet')) return;
  const x = e.clientX - boardEl.getBoundingClientRect().left;
  let nearest = 0;
  g.lanes.forEach((lx, i) => { if (Math.abs(lx - x) < Math.abs(g.lanes[nearest] - x)) nearest = i; });
  jumpTo(nearest);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a') jumpTo(lane - 1);
  if (e.key === 'ArrowRight' || e.key === 'd') jumpTo(lane + 1);
});

// ---------- menu hero: the prince on a bit of vine, the princess waiting ----------
const hero = $('#hero');
const hctx = hero.getContext('2d');
function setupHero() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  hero.width = 260 * d;
  hero.height = 170 * d;
  hctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawHero(t) {
  hctx.clearRect(0, 0, 260, 170);
  hctx.strokeStyle = '#5cbf7a';
  hctx.lineWidth = 6;
  hctx.lineCap = 'round';
  hctx.beginPath();
  for (let y = 0; y <= 170; y += 10) { const x = 80 + Math.sin(y / 30) * 5; if (y) hctx.lineTo(x, y); else hctx.moveTo(x, y); }
  hctx.stroke();
  hctx.fillStyle = '#7fdc9a';
  for (const [lx, ly, r] of [[92, 30, 0.7], [68, 75, -0.7], [92, 130, 0.7]]) { hctx.save(); hctx.translate(lx, ly); hctx.rotate(r); hctx.beginPath(); hctx.ellipse(0, 0, 11, 5.5, 0, 0, 6.283); hctx.fill(); hctx.restore(); }
  drawPrince(hctx, 80, 98, 96, { t });
  drawPrincess(hctx, 195, 92, 100, { t });
  hctx.font = '18px serif';
  hctx.textAlign = 'center';
  hctx.fillStyle = '#000';
  hctx.fillText('💕', 140, 40 + (reduced ? 0 : Math.sin(t * 3) * 4));
}

$('#home').addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => { sound.toggle(); renderMute(); });
window.addEventListener('resize', () => { fx.resize(); layout(); px = g.lanes[lane]; });
lockZoom();
mountGameMenu('vine-prince');

layout();
setupHero();
renderMute();
showMenu();
requestAnimationFrame(tick);
