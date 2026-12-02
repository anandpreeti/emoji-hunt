// Cake Stack art, drawn on canvas: pastel sponge layers with white frosting drips and
// sprinkles, a cake stand, birthday candles. All functions draw in "y down" canvas space;
// (x, yb) = the middle of a layer's front bottom edge.
import { mulberry32 } from '/shared/kit.js';

export const FLAVOURS = [
  { name: 'strawberry', sponge: '#ffc2d1', dark: '#f499b3', jam: '#ff7aa0' },
  { name: 'vanilla', sponge: '#fbe9d3', dark: '#e9cba6', jam: '#ffb3c6' },
  { name: 'matcha', sponge: '#c9ecb0', dark: '#9fd486', jam: '#f4ffe9' },
  { name: 'blueberry', sponge: '#cdd0ff', dark: '#a5a9f2', jam: '#8f84f0' },
  { name: 'lemon', sponge: '#fff59c', dark: '#f4dc4c', jam: '#ffe23d' },
];
const FROSTING = '#fffdfb';
const SPRINKLES = ['#ff7fb2', '#6fcfff', '#7fe0a8', '#ffd36e', '#c49bff'];
const ry = (w) => Math.min(9, Math.max(3, w * 0.07)); // depth of the top ellipse

// Decoration for one layer: drips along the front and sprinkles on top. Made once per layer.
export function makeDeco(w, seed) {
  const r = mulberry32(seed);
  const drips = [];
  for (let x = 6 + r() * 6; x < w - 5; x += 11 + r() * 9) drips.push({ x, len: 4 + r() * 13 });
  const sprinkles = [];
  const n = Math.max(2, Math.round(w / 14));
  for (let i = 0; i < n; i++) {
    sprinkles.push({ u: r() * 1.7 - 0.85, v: r() * 1.4 - 0.7, a: r() * 3.14, c: SPRINKLES[Math.floor(r() * SPRINKLES.length)] });
  }
  return { drips, sprinkles };
}

// A layer: sponge cylinder, a jam line, frosting on top with drips, sprinkles.
export function drawLayer(c, x, yb, w, h, fl, deco, { alpha = 1, flash = 0 } = {}) {
  if (w < 1) return;
  const e = ry(w);
  const top = yb - h;
  const L = x - w / 2;
  const R = x + w / 2;
  c.save();
  c.globalAlpha = alpha;

  // sponge body
  c.beginPath();
  c.moveTo(L, top);
  c.lineTo(L, yb);
  c.ellipse(x, yb, w / 2, e, 0, Math.PI, 0, true);
  c.lineTo(R, top);
  c.ellipse(x, top, w / 2, e, 0, 0, Math.PI, false);
  c.closePath();
  const gv = c.createLinearGradient(0, top, 0, yb + e);
  gv.addColorStop(0, fl.sponge);
  gv.addColorStop(1, fl.dark);
  c.fillStyle = gv;
  c.fill();
  const gh = c.createLinearGradient(L, 0, R, 0); // round shading
  gh.addColorStop(0, 'rgba(120,60,90,0.16)');
  gh.addColorStop(0.28, 'rgba(255,255,255,0)');
  gh.addColorStop(0.38, 'rgba(255,255,255,0.28)');
  gh.addColorStop(0.5, 'rgba(255,255,255,0)');
  gh.addColorStop(1, 'rgba(120,60,90,0.2)');
  c.fillStyle = gh;
  c.fill();
  c.strokeStyle = 'rgba(150,80,110,0.28)';
  c.lineWidth = 1.5;
  c.stroke();

  // jam / cream line through the middle
  c.save();
  c.clip();
  c.strokeStyle = fl.jam;
  c.lineWidth = Math.max(2, h * 0.12);
  c.beginPath();
  c.ellipse(x, top + h * 0.58, w / 2 + 2, e, 0, 0, Math.PI, false);
  c.stroke();
  c.restore();

  // frosting: the top, a rim along the front edge and drips
  c.fillStyle = FROSTING;
  c.strokeStyle = FROSTING;
  c.lineCap = 'round';
  c.lineWidth = Math.min(7, Math.max(3, w * 0.05));
  c.beginPath();
  c.ellipse(x, top + 1.5, w / 2 - 1, e, 0, 0.05, Math.PI - 0.05, false);
  c.stroke();
  c.lineWidth = Math.min(8, Math.max(3, w * 0.06));
  for (const d of deco.drips) {
    const dx = L + d.x;
    if (dx > R - 4) continue;
    const k = (dx - x) / (w / 2);
    const y0 = top + e * Math.sqrt(Math.max(0, 1 - k * k));
    const len = Math.min(d.len, h * 0.55);
    c.beginPath(); c.moveTo(dx, y0); c.lineTo(dx, y0 + len); c.stroke();
  }
  c.beginPath(); c.ellipse(x, top, w / 2, e, 0, 0, 6.283); c.fill();
  c.strokeStyle = 'rgba(200,160,190,0.35)';
  c.lineWidth = 1;
  c.stroke();
  // glossy highlight
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.beginPath(); c.ellipse(x - w * 0.22, top - e * 0.25, w * 0.1, e * 0.28, 0, 0, 6.283); c.fill();
  // sprinkles on top
  c.lineWidth = 2.4;
  for (const s of deco.sprinkles) {
    const sx = x + s.u * (w / 2 - 6) * 0.9;
    const sy = top + s.v * e * 0.7;
    if (Math.abs(sx - x) > w / 2 - 5) continue;
    c.strokeStyle = s.c;
    c.beginPath();
    c.moveTo(sx - Math.cos(s.a) * 2.6, sy - Math.sin(s.a) * 1.3);
    c.lineTo(sx + Math.cos(s.a) * 2.6, sy + Math.sin(s.a) * 1.3);
    c.stroke();
  }
  if (flash > 0) { // perfect-drop glow
    c.globalAlpha = alpha * flash * 0.55;
    c.fillStyle = '#fff6c4';
    c.beginPath(); c.ellipse(x, top + h * 0.4, w / 2 + 6, h * 0.8, 0, 0, 6.283); c.fill();
  }
  c.restore();
}

// A cake stand: a plate (its top at y) on a little pedestal. Returns the stand's height.
export function drawStand(c, x, y, w) {
  const pr = w / 2;
  c.save();
  // pedestal
  c.fillStyle = '#f2e9ff';
  c.beginPath();
  c.moveTo(x - 16, y + 8); c.lineTo(x - 9, y + 26); c.lineTo(x + 9, y + 26); c.lineTo(x + 16, y + 8);
  c.closePath(); c.fill();
  c.fillStyle = '#e6d9fb';
  c.beginPath(); c.ellipse(x, y + 30, pr * 0.42, 7, 0, 0, 6.283); c.fill();
  c.fillStyle = '#fbf8ff';
  c.beginPath(); c.ellipse(x, y + 28, pr * 0.42, 6, 0, 0, 6.283); c.fill();
  // plate
  c.fillStyle = '#e4d6fa';
  c.beginPath(); c.ellipse(x, y + 4, pr, 12, 0, 0, 6.283); c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath(); c.ellipse(x, y, pr, 11, 0, 0, 6.283); c.fill();
  c.strokeStyle = '#ffc2de';
  c.lineWidth = 2;
  c.setLineDash([2, 6]);
  c.beginPath(); c.ellipse(x, y, pr - 7, 7.5, 0, 0, 6.283); c.stroke();
  c.setLineDash([]);
  c.restore();
  return 32;
}

// A birthday candle standing on (x, y). pop 0..1 = how far it has popped in; t = time.
const CANDLES = ['#ffb3d1', '#a8dcff', '#b8f0c8', '#ffe28a', '#d6c2ff'];
export function drawCandle(c, x, y, i, pop, t, still = false) {
  if (pop <= 0) return;
  const s = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.35 * (1 - pop) - (1 - pop) * 0.6 : 1;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const col = CANDLES[i % CANDLES.length];
  c.fillStyle = col;
  c.beginPath(); c.roundRect(-3.5, -26, 7, 26, 2.5); c.fill();
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 2.2;
  for (let k = -30; k < 6; k += 7) { c.beginPath(); c.moveTo(-5, k + 4); c.lineTo(5, k - 2); c.stroke(); }
  c.restore();
  c.strokeStyle = '#6b4a4a';
  c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(0, -26); c.lineTo(0, -30); c.stroke();
  // flame
  const f = still ? 1 : 1 + Math.sin(t * 17 + i * 2) * 0.1 + Math.sin(t * 29 + i) * 0.06;
  const sway = still ? 0 : Math.sin(t * 9 + i) * 0.12;
  c.translate(0, -31);
  c.rotate(sway);
  const glow = c.createRadialGradient(0, -5, 0, 0, -5, 16);
  glow.addColorStop(0, 'rgba(255,225,140,0.55)');
  glow.addColorStop(1, 'rgba(255,225,140,0)');
  c.fillStyle = glow;
  c.beginPath(); c.arc(0, -5, 16, 0, 6.283); c.fill();
  c.scale(1, f);
  c.fillStyle = '#ffb347';
  c.beginPath();
  c.moveTo(0, -14);
  c.bezierCurveTo(6, -6, 5, 1, 0, 1);
  c.bezierCurveTo(-5, 1, -6, -6, 0, -14);
  c.fill();
  c.fillStyle = '#fff1a8';
  c.beginPath(); c.ellipse(0, -3.5, 2.4, 4, 0, 0, 6.283); c.fill();
  c.restore();
}
