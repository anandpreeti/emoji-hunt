// Bubble Bath art: the bunny in its bathtub, glossy bubbles, hearts. All drawn on canvas.
// drawBath(ctx, cx, bottom, w, opts) draws the tub (with the bunny peeking out of the foam)
// so that its feet stand on `bottom`. opts: t, warmth 0..1 (pink → blue water), mood
// ('calm' | 'cold' | 'happy' | 'sad'), splash 0..1 (happy bounce).
import { reducedMotion as reduced } from '/shared/kit.js';

export const COLOURS = [
  { name: 'pink', light: '#ffe1ee', base: '#ffadd0', edge: '#ff7fb6' },
  { name: 'mint', light: '#ddfff0', base: '#9ff0cb', edge: '#4fd79e' },
  { name: 'lemon', light: '#fffbe0', base: '#ffe78c', edge: '#ffc93f' },
  { name: 'lilac', light: '#f0e8ff', base: '#cdb8ff', edge: '#a283ff' },
  { name: 'sky', light: '#e4f5ff', base: '#ade0ff', edge: '#6fc0ff' },
];

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const mixRgb = (a, b, k) => a.map((v, i) => Math.round(lerp(v, b[i], k)));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const WARM = [255, 182, 212];
const COOL = [150, 204, 255];
export const waterColour = (warmth) => mixRgb(COOL, WARM, warmth);

function oval(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); }

export function drawHeart(c, x, y, s, colour, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.6, y - s * 1.25, x, y - s * 0.45);
  c.bezierCurveTo(x + s * 0.6, y - s * 1.25, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  oval(c, x - s * 0.45, y - s * 0.35, s * 0.22, s * 0.14, -0.6);
  c.restore();
}

// A glossy soap bubble. b: { x, y, r, c (colour index), duck, phase, grow }.
export function drawBubble(c, b, t) {
  const col = COLOURS[b.c];
  const k = b.grow ?? 1;
  const r = b.r * (0.4 + 0.6 * k);
  const wob = reduced ? 0 : Math.sin(t * 3.1 + b.phase) * 0.045;
  c.save();
  c.translate(b.x, b.y);
  c.scale(1 + wob, 1 - wob);
  c.globalAlpha = Math.min(1, k * 1.5);
  // soft shadow-glow
  const gr = c.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.08, 0, 0, r);
  gr.addColorStop(0, col.light + (b.duck ? '99' : 'cc'));
  gr.addColorStop(0.6, col.base + (b.duck ? 'bb' : 'dd'));
  gr.addColorStop(1, col.edge);
  c.fillStyle = gr;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.globalAlpha = Math.min(1, k * 1.5);
  if (b.duck) {
    c.font = `${Math.round(r * 1.05)}px serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#000';
    const bob = reduced ? 0 : Math.sin(t * 2.2 + b.phase) * 0.12;
    c.save();
    c.rotate(bob);
    c.fillText('🦆', 0, r * 0.06);
    c.restore();
  }
  // rim + shine
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = Math.max(1.5, r * 0.07);
  c.beginPath(); c.arc(0, 0, r - c.lineWidth / 2, 0, TAU); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  oval(c, -r * 0.36, -r * 0.42, r * 0.28, r * 0.14, -0.7);
  oval(c, -r * 0.6, -r * 0.08, r * 0.07, r * 0.07);
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = Math.max(1, r * 0.06);
  c.beginPath(); c.arc(0, 0, r * 0.72, 0.25, 1.1); c.stroke();
  if (b.duck) { // a little gold sparkle so duck bubbles stand out
    const tw = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 5 + b.phase);
    drawSparkle(c, r * 0.72, -r * 0.7, r * 0.26 * tw, '#ffd36e');
  }
  c.restore();
}

export function drawSparkle(c, x, y, s, colour) {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.fill();
}

// Geometry of the tub for a given width (so the game can place bubbles at its foam line).
export function tubGeometry(cx, bottom, w) {
  const h = w * 0.34;
  const feet = w * 0.07;
  const rimY = bottom - feet - h;
  const headR = w * 0.13;
  return { cx, w, h, rimY, bottom, headR, headY: rimY - headR * 0.95 };
}

function drawBunny(c, x, y, R, t, mood) {
  const happy = mood === 'happy';
  const cold = mood === 'cold' || mood === 'sad';
  const shiver = cold && !reduced ? Math.sin(t * 38) * R * 0.03 : 0;
  c.save();
  c.translate(x + shiver, y);
  const skin = '#fffafc';
  const inner = '#ffc9df';
  // floppy ears, hanging down beside the cheeks
  const sway = reduced ? 0 : Math.sin(t * 1.8) * 0.06;
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * R * 0.66, -R * 0.32);
    c.rotate(-s * (1.0 + sway + (happy && !reduced ? Math.sin(t * 9) * 0.15 : 0)));
    c.fillStyle = '#f6dde9';
    oval(c, s * R * 0.08, R * 0.55, R * 0.3, R * 0.68);
    c.fillStyle = skin;
    oval(c, s * R * 0.05, R * 0.52, R * 0.28, R * 0.64);
    c.fillStyle = inner;
    oval(c, s * R * 0.06, R * 0.58, R * 0.15, R * 0.48);
    c.restore();
  }
  // head
  c.fillStyle = '#f3dbe8';
  oval(c, 0, R * 0.04, R * 1.02, R * 0.94);
  c.fillStyle = skin;
  oval(c, 0, 0, R, R * 0.92);
  // shower cap: lilac dome with white dots and a frilly band
  c.save();
  c.beginPath();
  c.ellipse(0, -R * 0.3, R * 0.98, R * 0.78, 0, Math.PI, TAU);
  c.closePath();
  c.fillStyle = '#d8c6ff';
  c.fill();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [dx, dy, dr] of [[-0.5, -0.62, 0.09], [-0.05, -0.92, 0.08], [0.42, -0.7, 0.1], [-0.2, -0.5, 0.06], [0.2, -0.45, 0.06], [0.72, -0.42, 0.06], [-0.78, -0.36, 0.06]]) {
    oval(c, dx * R, dy * R, dr * R, dr * R);
  }
  c.fillStyle = 'rgba(255,255,255,0.35)';
  oval(c, -R * 0.42, -R * 0.82, R * 0.3, R * 0.12, -0.4);
  c.restore();
  c.fillStyle = '#ffc2dc';
  for (let i = -5; i <= 5; i++) {
    const fx = i * R * 0.19;
    const fy = -R * 0.3 + (Math.abs(i) > 3 ? -R * 0.05 : 0);
    oval(c, fx, fy, R * 0.13, R * 0.1);
  }
  // pom-pom bow on the cap
  c.fillStyle = '#ff9cc8';
  oval(c, R * 0.5, -R * 0.98, R * 0.16, R * 0.11, 0.5);
  oval(c, R * 0.74, -R * 0.84, R * 0.16, R * 0.11, 0.5);
  c.fillStyle = '#ff7fb6';
  oval(c, R * 0.62, -R * 0.91, R * 0.08, R * 0.08);

  // eyes
  const ey = R * 0.14;
  c.strokeStyle = '#3a2a4a';
  c.lineCap = 'round';
  c.lineWidth = R * 0.075;
  for (const s of [-1, 1]) {
    const ex = s * R * 0.38;
    if (happy) {
      c.beginPath(); c.arc(ex, ey + R * 0.06, R * 0.12, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else if (mood === 'sad') {
      c.beginPath(); c.moveTo(ex - R * 0.11, ey + R * 0.02); c.quadraticCurveTo(ex, ey + R * 0.1, ex + R * 0.11, ey + R * 0.02); c.stroke();
    } else {
      const blink = !reduced && (t % 4.1) < 0.13;
      if (blink) {
        c.beginPath(); c.moveTo(ex - R * 0.11, ey); c.quadraticCurveTo(ex, ey + R * 0.08, ex + R * 0.11, ey); c.stroke();
      } else {
        c.fillStyle = '#3a2a4a';
        oval(c, ex, ey, R * 0.12, R * 0.15);
        c.fillStyle = '#fff';
        oval(c, ex + R * 0.04, ey - R * 0.06, R * 0.05, R * 0.05);
        oval(c, ex - R * 0.04, ey + R * 0.06, R * 0.022, R * 0.022);
      }
    }
  }
  // rosy (or chilly) cheeks
  c.fillStyle = cold ? 'rgba(130,180,255,0.55)' : 'rgba(255,128,170,0.5)';
  oval(c, -R * 0.62, R * 0.38, R * 0.17, R * 0.1);
  oval(c, R * 0.62, R * 0.38, R * 0.17, R * 0.1);
  // nose + mouth
  c.fillStyle = '#ff8fb8';
  oval(c, 0, R * 0.33, R * 0.08, R * 0.055);
  c.strokeStyle = '#8a4a6a';
  c.lineWidth = R * 0.05;
  if (happy) {
    c.fillStyle = '#d8507f';
    c.beginPath(); c.moveTo(-R * 0.14, R * 0.42); c.quadraticCurveTo(0, R * 0.66, R * 0.14, R * 0.42); c.closePath(); c.fill();
    c.fillStyle = '#ff9cbc';
    oval(c, 0, R * 0.52, R * 0.06, R * 0.035);
  } else if (mood === 'sad') {
    c.beginPath(); c.moveTo(-R * 0.1, R * 0.5); c.quadraticCurveTo(0, R * 0.43, R * 0.1, R * 0.5); c.stroke();
  } else {
    c.beginPath();
    c.moveTo(-R * 0.13, R * 0.42);
    c.quadraticCurveTo(-R * 0.065, R * 0.5, 0, R * 0.4);
    c.quadraticCurveTo(R * 0.065, R * 0.5, R * 0.13, R * 0.42);
    c.stroke();
  }
  if (cold) { // chilly little ice sparkles around the head
    const tw = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 6);
    drawSparkle(c, -R * 1.2, -R * 0.75, R * 0.2 * tw, '#8fd0ff');
    drawSparkle(c, R * 1.25, -R * 0.45, R * 0.16 * (1.75 - tw), '#8fd0ff');
    drawSparkle(c, -R * 1.0, -R * 1.15, R * 0.1, '#bfe6ff');
  }
  c.restore();
}

export function drawBath(c, cx, bottom, w, { t = 0, warmth = 1, mood = 'calm', splash = 0 } = {}) {
  const G = tubGeometry(cx, bottom, w);
  const { h, rimY, headR, headY } = G;
  const water = waterColour(warmth);
  // shadow on the floor
  c.fillStyle = 'rgba(120,70,140,0.13)';
  oval(c, cx, bottom - 2, w * 0.5, w * 0.045);
  // gold claw feet
  c.fillStyle = '#ffd36e';
  for (const s of [-1, 1]) {
    c.save();
    c.translate(cx + s * w * 0.33, bottom - w * 0.05);
    oval(c, 0, 0, w * 0.055, w * 0.05);
    c.fillStyle = '#ffe9a8';
    oval(c, -w * 0.015, -w * 0.015, w * 0.02, w * 0.014);
    c.restore();
  }
  // steam (only when warm)
  if (warmth > 0.25 && !reduced) {
    c.strokeStyle = `rgba(255,255,255,${0.55 * Math.min(1, (warmth - 0.25) * 2)})`;
    c.lineWidth = 4;
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const sx = cx + (i - 1) * w * 0.3;
      const ph = (t * 0.5 + i * 0.37) % 1;
      const sy = rimY - h * 0.15 - ph * h * 0.9;
      c.globalAlpha = Math.sin(ph * Math.PI);
      c.beginPath();
      c.moveTo(sx, sy + 16);
      c.bezierCurveTo(sx - 8, sy + 8, sx + 8, sy, sx, sy - 10);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  // water surface inside the rim
  c.fillStyle = rgb(water);
  oval(c, cx, rimY, w * 0.47, h * 0.17);
  // foam: two fluffy heaps either side of the bunny (behind its ears) and a low collar
  // under its chin (in front), so the bunny looks like it's sitting in the suds
  const foamWob = reduced ? 0 : t;
  const foam = (front) => {
    for (let i = 0; i < 15; i++) {
      const k = i / 14;
      const side = Math.abs(k - 0.5) * 2; // 0 in the middle, 1 at the ends
      if ((side < 0.4) !== front) continue;
      const fx = cx + (k - 0.5) * w * 0.88;
      const heap = Math.sin(side * Math.PI * 0.85) ** 2;
      const fy = rimY - h * 0.02 - heap * h * 0.2 + Math.sin(foamWob * 2 + i * 1.7) * 1.5;
      const fr = w * (0.04 + 0.03 * heap + 0.01 * Math.sin(i * 2.3 + 1) ** 2);
      c.fillStyle = 'rgba(255,255,255,0.97)';
      oval(c, fx, fy, fr, fr * 0.9);
      c.fillStyle = rgb(mixRgb(water, [255, 255, 255], 0.7), 0.9);
      oval(c, fx + fr * 0.2, fy + fr * 0.35, fr * 0.6, fr * 0.3);
    }
  };
  foam(false);
  const bounce = splash > 0 && !reduced ? Math.abs(Math.sin(t * 9)) * headR * 0.35 * splash : 0;
  drawBunny(c, cx, headY - bounce, headR, t, mood);
  foam(true);
  // tub body (front)
  const gr = c.createLinearGradient(0, rimY, 0, rimY + h);
  gr.addColorStop(0, rgb(mixRgb(water, [255, 255, 255], 0.88)));
  gr.addColorStop(1, rgb(mixRgb(water, [255, 255, 255], 0.25)));
  c.fillStyle = gr;
  c.beginPath();
  c.moveTo(cx - w * 0.5, rimY);
  c.bezierCurveTo(cx - w * 0.5, rimY + h * 0.95, cx - w * 0.4, rimY + h, cx - w * 0.3, rimY + h);
  c.lineTo(cx + w * 0.3, rimY + h);
  c.bezierCurveTo(cx + w * 0.4, rimY + h, cx + w * 0.5, rimY + h * 0.95, cx + w * 0.5, rimY);
  c.closePath();
  c.fill();
  // a row of pastel hearts on the tub
  for (let i = -2; i <= 2; i++) {
    drawHeart(c, cx + i * w * 0.15, rimY + h * 0.55, w * 0.028, i % 2 ? '#ffb3d1' : '#d8c6ff', 0.9);
  }
  c.fillStyle = 'rgba(255,255,255,0.6)';
  oval(c, cx - w * 0.36, rimY + h * 0.42, w * 0.03, h * 0.22, 0.25);
  // rim
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(cx - w * 0.53, rimY - h * 0.06, w * 1.06, h * 0.17, h * 0.085);
  c.fill();
  c.fillStyle = rgb(mixRgb(water, [255, 255, 255], 0.55));
  c.beginPath();
  c.roundRect(cx - w * 0.53, rimY + h * 0.05, w * 1.06, h * 0.06, h * 0.03);
  c.fill();
  // paws resting on the rim
  for (const s of [-1, 1]) {
    const px = cx + s * headR * 0.95;
    const py = rimY - h * 0.03 - (splash > 0 && !reduced ? Math.abs(Math.sin(t * 9 + s)) * headR * 0.3 : 0);
    c.fillStyle = '#f0c8da';
    oval(c, px, py + 2, headR * 0.36, headR * 0.27);
    c.fillStyle = '#fffafc';
    oval(c, px, py, headR * 0.34, headR * 0.25);
    c.fillStyle = '#ffb6d2';
    for (const d of [-1, 0, 1]) oval(c, px + d * headR * 0.13, py - headR * 0.06, headR * 0.06, headR * 0.055);
    oval(c, px, py + headR * 0.08, headR * 0.1, headR * 0.075);
  }
  return G;
}
