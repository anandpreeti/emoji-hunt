// Tiny Arcade shared kit: the bits every game reuses.
// Import with an absolute path: import { … } from '/shared/kit.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- randomness ----------
// Seeded generator (same seed = same sequence). Games use it for ?seed=<n> and daily puzzles.
export function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- saved progress ----------
// Each game gets its own key prefix (e.g. 'eh.', 'ns.') so saves never collide.
export function makeStore(prefix) {
  return {
    read(key, fallback) {
      try { const v = localStorage.getItem(prefix + key); return v == null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    write(key, value) {
      try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch { /* private mode */ }
    },
  };
}

// ---------- sound (generated, no audio files) ----------
export function createSound(store) {
  let ac = null;
  let muted = store.read('muted', false);
  function unlock() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, when = 0) {
    if (muted) return;
    const a = unlock();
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
  return {
    unlock,
    tone,
    note: (semi, base = 523.25) => base * 2 ** (semi / 12),
    get muted() { return muted; },
    toggle() { muted = !muted; store.write('muted', muted); return muted; },
  };
}

// ---------- confetti / sparkles on a full-screen canvas ----------
export function createConfetti(canvas, { colors, reduced = reducedMotion } = {}) {
  const ctx = canvas.getContext('2d');
  let parts = [];
  let dirty = false;
  const pickColor = () => colors[Math.floor(Math.random() * colors.length)];
  function resize() {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * d;
    canvas.height = innerHeight * d;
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
        c: pickColor(), life: 0.9 + Math.random() * 0.6, rect: Math.random() < 0.6,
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
        c: pickColor(), life: 3 + Math.random() * 1.5, rect: Math.random() < 0.7,
      });
    }
  }
  function draw(dt) {
    if (!parts.length && !dirty) return;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    dirty = parts.length > 0;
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
  resize();
  return { resize, burst, shower, draw };
}

// ---------- feedback ----------
// Text that pops up and floats away. kind: 'good' | 'bad' | 'good big'
export function floatText(x, y, text, kind) {
  const el = document.createElement('div');
  el.className = `float ${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.addEventListener('animationend', () => el.remove(), { once: true });
  document.body.append(el);
}

// Flies an emoji from (x, y) into a tray slot, then bounces the slot.
export function flyTo(x, y, emoji, slot, size = 40) {
  const c = document.createElement('div');
  c.className = 'fly';
  c.textContent = emoji;
  c.style.left = `${x}px`;
  c.style.top = `${y}px`;
  c.style.fontSize = `${size}px`;
  document.body.append(c);
  const to = slot.getBoundingClientRect();
  const dx = to.left + to.width / 2 - x;
  const dy = to.top + to.height / 2 - y;
  c.getBoundingClientRect(); // commit the start position before transitioning
  c.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${40 / size})`;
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

// Restarts a CSS animation class on an element (shake, hurt, …).
export function replayClass(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Overlay card: same markup in every game (#overlay with #ov-emoji, #ov-title, #stars,
// #ov-text, #next, #home). `kind` 'win' shows it after .55s, 'lose' after 1.4s.
export function createOverlay() {
  const $ = (s) => document.querySelector(s);
  let action = null;
  $('#next').addEventListener('click', () => action && action());
  return {
    show({ kind = 'win', emoji, title, stars = 0, squares = '', text, button, onButton }) {
      $('#ov-emoji').textContent = emoji;
      $('#ov-title').textContent = title;
      $('#ov-text').textContent = text;
      $('#next').textContent = button;
      const starsEl = $('#stars');
      starsEl.replaceChildren();
      if (squares) {
        const q = document.createElement('div');
        q.className = 'squares';
        q.textContent = squares;
        starsEl.append(q);
      }
      if (stars) {
        for (let i = 0; i < 3; i++) {
          const s = document.createElement('span');
          s.textContent = '★';
          if (i < stars) { s.className = 'on'; s.style.animationDelay = `${0.8 + i * 0.18}s`; }
          starsEl.append(s);
        }
      }
      action = onButton;
      document.body.dataset.overlay = kind;
    },
    hide() { delete document.body.dataset.overlay; },
  };
}

// No pinch zoom / double-tap zoom on iOS.
export function lockZoom() {
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}
