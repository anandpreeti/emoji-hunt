// Vine Prince characters, drawn on canvas (not emoji): a cute chibi prince and princess,
// both dressed in white. S = the character's height in px; (x, y) = the middle of the body.
import { reducedMotion as reduced } from '/shared/kit.js';

const SKIN = '#ffe3cf';
const CHEEK = 'rgba(255,130,160,0.55)';
const INK = '#3a2a4a';
const WHITE = '#ffffff';
const LINE = '#e6ddf2';
const GOLD = '#ffd36e';

function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 6.283); c.fill(); }
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function limb(c, x1, y1, x2, y2, w) { // white sleeve / leg with a soft outline
  c.lineCap = 'round';
  c.strokeStyle = LINE;
  c.lineWidth = w * 1.25;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.strokeStyle = WHITE;
  c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function eyes(c, S, y, sad, blink) {
  for (const sx of [-1, 1]) {
    const ex = sx * 0.068 * S;
    if (sad || blink) {
      c.strokeStyle = INK;
      c.lineWidth = 0.022 * S;
      c.beginPath();
      if (sad) { c.moveTo(ex - 0.03 * S, y - 0.01 * S); c.lineTo(ex + 0.03 * S, y + 0.01 * S * sx); }
      else { c.moveTo(ex - 0.035 * S, y); c.quadraticCurveTo(ex, y + 0.025 * S, ex + 0.035 * S, y); }
      c.stroke();
    } else {
      c.fillStyle = INK;
      ellipse(c, ex, y, 0.034 * S, 0.044 * S);
      c.fillStyle = WHITE;
      ellipse(c, ex + 0.012 * S, y - 0.015 * S, 0.013 * S, 0.013 * S);
      ellipse(c, ex - 0.01 * S, y + 0.014 * S, 0.006 * S, 0.006 * S);
    }
  }
}
function face(c, S, cy, { sad = false, t = 0, surprised = false } = {}) {
  if (surprised) { // big sparkly eyes, rosy cheeks, a little "o" mouth
    for (const sx of [-1, 1]) {
      const ex = sx * 0.07 * S;
      c.fillStyle = INK;
      ellipse(c, ex, cy + 0.015 * S, 0.042 * S, 0.055 * S);
      c.fillStyle = WHITE;
      ellipse(c, ex + 0.014 * S, cy - 0.005 * S, 0.016 * S, 0.016 * S);
      ellipse(c, ex - 0.012 * S, cy + 0.035 * S, 0.008 * S, 0.008 * S);
    }
    c.fillStyle = 'rgba(255,110,150,0.7)';
    ellipse(c, -0.12 * S, cy + 0.075 * S, 0.045 * S, 0.028 * S);
    ellipse(c, 0.12 * S, cy + 0.075 * S, 0.045 * S, 0.028 * S);
    c.fillStyle = '#c0567a';
    ellipse(c, 0, cy + 0.095 * S, 0.022 * S, 0.028 * S);
    c.fillStyle = '#ff9ab8';
    ellipse(c, 0, cy + 0.105 * S, 0.012 * S, 0.012 * S);
    return;
  }
  const blink = !reduced && (t % 3.3) < 0.12;
  eyes(c, S, cy + 0.02 * S, sad, blink);
  c.fillStyle = CHEEK;
  ellipse(c, -0.115 * S, cy + 0.07 * S, 0.035 * S, 0.022 * S);
  ellipse(c, 0.115 * S, cy + 0.07 * S, 0.035 * S, 0.022 * S);
  c.strokeStyle = '#c0567a';
  c.lineWidth = 0.018 * S;
  c.lineCap = 'round';
  c.beginPath();
  if (sad) c.arc(0, cy + 0.12 * S, 0.03 * S, Math.PI * 1.15, Math.PI * 1.85);
  else c.arc(0, cy + 0.07 * S, 0.03 * S, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();
}

// The prince, climbing: hands reach up to the vine above his head, arms and legs alternate.
export function drawPrince(c, x, y, S, { t = 0, climb = true, sad = false } = {}) {
  const k = climb && !reduced ? Math.sin(t * 9) : 0;
  c.save();
  c.translate(x, y);

  // lilac cape behind
  c.fillStyle = '#e4d8ff';
  c.beginPath();
  c.moveTo(-0.15 * S, -0.06 * S);
  c.quadraticCurveTo(-0.25 * S, 0.18 * S, -0.19 * S, 0.33 * S);
  c.quadraticCurveTo(0, 0.37 * S, 0.19 * S, 0.33 * S);
  c.quadraticCurveTo(0.25 * S, 0.18 * S, 0.15 * S, -0.06 * S);
  c.closePath();
  c.fill();

  // legs (white) + little boots
  for (const side of [-1, 1]) {
    const lift = side * k * 0.06 * S;
    limb(c, side * 0.075 * S, 0.16 * S, side * 0.085 * S, 0.3 * S - lift, 0.1 * S);
    c.fillStyle = '#d9a066';
    ellipse(c, side * 0.09 * S, 0.35 * S - lift, 0.065 * S, 0.04 * S);
  }

  // arms up to the vine
  for (const side of [-1, 1]) {
    const hx = side * 0.075 * S;
    const hy = -0.5 * S + side * k * 0.07 * S;
    limb(c, side * 0.13 * S, -0.02 * S, hx, hy + 0.04 * S, 0.075 * S);
    c.fillStyle = SKIN;
    ellipse(c, hx, hy, 0.043 * S, 0.043 * S);
  }

  // white coat with a gold belt, buttons and a pastel-blue sash
  c.fillStyle = WHITE;
  c.strokeStyle = LINE;
  c.lineWidth = 0.014 * S;
  roundRect(c, -0.155 * S, -0.07 * S, 0.31 * S, 0.29 * S, 0.08 * S);
  c.fill();
  c.stroke();
  c.strokeStyle = '#a8dcff';
  c.lineWidth = 0.04 * S;
  c.beginPath(); c.moveTo(-0.12 * S, -0.05 * S); c.lineTo(0.11 * S, 0.12 * S); c.stroke();
  c.fillStyle = GOLD;
  c.fillRect(-0.155 * S, 0.13 * S, 0.31 * S, 0.035 * S);
  for (const by of [-0.02, 0.04]) ellipse(c, 0.04 * S, by * S, 0.016 * S, 0.016 * S);

  // head: hair, face, fringe, crown
  const hy = -0.27 * S;
  c.fillStyle = '#b97a45';
  ellipse(c, 0, hy - 0.01 * S, 0.205 * S, 0.195 * S);
  c.fillStyle = SKIN;
  ellipse(c, 0, hy + 0.025 * S, 0.17 * S, 0.16 * S);
  c.fillStyle = '#b97a45';
  c.beginPath();
  c.moveTo(-0.2 * S, hy - 0.01 * S);
  c.quadraticCurveTo(-0.1 * S, hy - 0.2 * S, 0.06 * S, hy - 0.16 * S);
  c.quadraticCurveTo(0.2 * S, hy - 0.12 * S, 0.2 * S, hy - 0.01 * S);
  c.quadraticCurveTo(0.1 * S, hy - 0.08 * S, 0.02 * S, hy - 0.05 * S);
  c.quadraticCurveTo(-0.08 * S, hy - 0.09 * S, -0.2 * S, hy - 0.01 * S);
  c.fill();
  face(c, S, hy, { sad, t });
  // crown
  c.fillStyle = GOLD;
  c.beginPath();
  const cb = hy - 0.15 * S;
  c.moveTo(-0.1 * S, cb);
  c.lineTo(-0.1 * S, cb - 0.06 * S);
  c.lineTo(-0.05 * S, cb - 0.025 * S);
  c.lineTo(0, cb - 0.085 * S);
  c.lineTo(0.05 * S, cb - 0.025 * S);
  c.lineTo(0.1 * S, cb - 0.06 * S);
  c.lineTo(0.1 * S, cb);
  c.closePath();
  c.fill();
  c.fillStyle = '#ff7fb8';
  ellipse(c, 0, cb - 0.025 * S, 0.016 * S, 0.016 * S);
  c.restore();
}

// The princess in a white ball gown, waving — or surprised, with her hands on her cheeks.
export function drawPrincess(c, x, y, S, { t = 0, wave = true, surprised = false } = {}) {
  c.save();
  c.translate(x, y);
  const hy = -0.28 * S;

  // long golden hair behind
  c.fillStyle = '#ffd27a';
  c.beginPath();
  c.moveTo(-0.19 * S, hy - 0.04 * S);
  c.quadraticCurveTo(-0.26 * S, 0.02 * S, -0.17 * S, 0.1 * S);
  c.lineTo(0.17 * S, 0.1 * S);
  c.quadraticCurveTo(0.26 * S, 0.02 * S, 0.19 * S, hy - 0.04 * S);
  c.closePath();
  c.fill();

  // white ball gown with a scalloped hem, pink ribbon and sparkles
  c.fillStyle = WHITE;
  c.strokeStyle = LINE;
  c.lineWidth = 0.014 * S;
  c.beginPath();
  c.moveTo(-0.1 * S, -0.02 * S);
  c.quadraticCurveTo(-0.3 * S, 0.22 * S, -0.31 * S, 0.38 * S);
  for (let i = 0; i < 5; i++) {
    const x0 = -0.31 * S + i * 0.124 * S;
    c.quadraticCurveTo(x0 + 0.062 * S, 0.43 * S, x0 + 0.124 * S, 0.38 * S);
  }
  c.quadraticCurveTo(0.3 * S, 0.22 * S, 0.1 * S, -0.02 * S);
  c.closePath();
  c.fill();
  c.stroke();
  roundRect(c, -0.105 * S, -0.12 * S, 0.21 * S, 0.14 * S, 0.05 * S);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffb3d9';
  c.fillRect(-0.11 * S, -0.02 * S, 0.22 * S, 0.035 * S);
  ellipse(c, 0, 0, 0.035 * S, 0.025 * S);
  c.fillStyle = '#ffc9e3';
  for (const [sx, sy] of [[-0.15, 0.2], [0.05, 0.15], [0.17, 0.28], [-0.05, 0.32], [0.1, 0.06]]) ellipse(c, sx * S, sy * S, 0.012 * S, 0.012 * S);

  // arms: one holding the gown, one waving (surprised: both drawn later, hands on her cheeks)
  if (!surprised) {
    limb(c, -0.1 * S, -0.08 * S, -0.17 * S, 0.06 * S, 0.06 * S);
    c.fillStyle = SKIN;
    ellipse(c, -0.18 * S, 0.08 * S, 0.035 * S, 0.035 * S);
    const wa = wave && !reduced ? Math.sin(t * 6) * 0.35 : 0;
    const ax = 0.1 * S + Math.cos(-1.1 + wa) * 0.17 * S;
    const ay = -0.08 * S + Math.sin(-1.1 + wa) * 0.17 * S;
    limb(c, 0.1 * S, -0.08 * S, ax, ay, 0.06 * S);
    c.fillStyle = SKIN;
    ellipse(c, ax, ay, 0.035 * S, 0.035 * S);
  }

  // head: face, fringe, tiara
  c.fillStyle = SKIN;
  ellipse(c, 0, hy + 0.02 * S, 0.165 * S, 0.155 * S);
  c.fillStyle = '#ffd27a';
  c.beginPath();
  c.moveTo(-0.19 * S, hy + 0.02 * S);
  c.quadraticCurveTo(-0.15 * S, hy - 0.2 * S, 0, hy - 0.17 * S);
  c.quadraticCurveTo(0.15 * S, hy - 0.2 * S, 0.19 * S, hy + 0.02 * S);
  c.quadraticCurveTo(0.1 * S, hy - 0.07 * S, 0, hy - 0.06 * S);
  c.quadraticCurveTo(-0.1 * S, hy - 0.07 * S, -0.19 * S, hy + 0.02 * S);
  c.fill();
  face(c, S, hy, { t: t + 1.3, surprised });
  if (surprised) { // hands on her cheeks
    for (const sx of [-1, 1]) {
      limb(c, sx * 0.1 * S, -0.08 * S, sx * 0.16 * S, hy + 0.12 * S, 0.06 * S);
      c.fillStyle = SKIN;
      ellipse(c, sx * 0.155 * S, hy + 0.09 * S, 0.04 * S, 0.045 * S);
    }
  }
  c.fillStyle = GOLD;
  c.beginPath();
  const tb = hy - 0.14 * S;
  c.moveTo(-0.08 * S, tb);
  c.quadraticCurveTo(0, tb - 0.1 * S, 0.08 * S, tb);
  c.quadraticCurveTo(0, tb - 0.04 * S, -0.08 * S, tb);
  c.fill();
  c.fillStyle = '#a8dcff';
  ellipse(c, 0, tb - 0.05 * S, 0.018 * S, 0.018 * S);
  c.restore();
}
