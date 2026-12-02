// Garden Friends art: plants (seed → sprout → bud → flower with a tiny face), soil patches,
// the smiling sun, clouds, the picket fence, the watering can, speech bubbles and the bouquet.
// Everything is drawn on canvas; only the critters (💧 🐛 🦋 🐝) are emoji.

export const KINDS = ['tulip', 'daisy', 'rose', 'sunflower'];
export const KIND_EMOJI = { tulip: '🌷', daisy: '🌼', rose: '🌹', sunflower: '🌻' };
export const PALETTES = {
  tulip: [
    { petal: '#ffa6cc', deep: '#ff80b5' },
    { petal: '#cdb0ff', deep: '#ad8cf5' },
    { petal: '#ffbf96', deep: '#ff9f72' },
  ],
  daisy: [
    { petal: '#ffffff', deep: '#ffe1ef', centre: '#ffd76a' },
    { petal: '#ffe6fb', deep: '#f6c6f0', centre: '#ffd76a' },
  ],
  rose: [
    { petal: '#ffa8bd', deep: '#ff7f9d' },
    { petal: '#ffc6ad', deep: '#ffa086' },
  ],
  sunflower: [{ petal: '#ffe06b', deep: '#ffc93c', centre: '#e8b07a' }],
};

const TAU = Math.PI * 2;
const WILT = '#cdb8a6';
const INK = '#4a3442';

// mix('#rrggbb', '#rrggbb', k) → rgb() string
export function mix(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

// ---------- faces ----------
// mood: 'happy' | 'sleepy' (buds) | 'sad' (droopy / wilted)
export function drawFace(ctx, x, y, r, t, phase, mood = 'happy') {
  ctx.save();
  ctx.translate(x, y);
  const ex = r * 0.3;
  const ey = -r * 0.08;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, r * 0.1);
  const blink = mood === 'happy' && ((t + phase * 3) % 4.2) < 0.13;
  if (mood === 'sleepy' || blink) {
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * ex, ey - r * 0.02, r * 0.11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  } else if (mood === 'sad') {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * ex, ey + r * 0.06, r * 0.1, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
    }
  } else {
    for (const s of [-1, 1]) {
      ctx.fillStyle = INK;
      ellipse(ctx, s * ex, ey, r * 0.1, r * 0.13);
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, s * ex + r * 0.035, ey - r * 0.05, r * 0.04, r * 0.04);
    }
  }
  ctx.fillStyle = 'rgba(255,120,160,0.45)';
  ellipse(ctx, -r * 0.52, r * 0.14, r * 0.15, r * 0.09);
  ellipse(ctx, r * 0.52, r * 0.14, r * 0.15, r * 0.09);
  ctx.beginPath();
  if (mood === 'sad') ctx.arc(0, r * 0.36, r * 0.13, 1.2 * Math.PI, 1.8 * Math.PI);
  else ctx.arc(0, r * 0.08, r * (mood === 'sleepy' ? 0.08 : 0.15), 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

// ---------- flower heads (drawn centred at 0,0, radius r) ----------
function headColours(col, wilt) {
  if (!wilt) return col;
  return {
    petal: mix(col.petal, WILT, wilt * 0.85),
    deep: mix(col.deep, WILT, wilt * 0.85),
    centre: col.centre ? mix(col.centre, '#bfa58c', wilt * 0.8) : undefined,
  };
}

export function drawHead(ctx, kind, col, r, t, phase, mood, wilt = 0) {
  const c = headColours(col, wilt);
  let faceY = r * 0.05;
  let faceR = r * 0.55;
  if (kind === 'tulip') {
    ctx.fillStyle = c.deep;
    ellipse(ctx, -r * 0.5, -r * 0.05, r * 0.45, r * 0.78, -0.35);
    ellipse(ctx, r * 0.5, -r * 0.05, r * 0.45, r * 0.78, 0.35);
    ctx.fillStyle = c.petal;
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.45);
    ctx.quadraticCurveTo(-r * 0.92, r * 0.85, 0, r * 0.88);
    ctx.quadraticCurveTo(r * 0.92, r * 0.85, r * 0.8, -r * 0.45);
    ctx.quadraticCurveTo(r * 0.55, -r * 0.05, r * 0.38, -r * 0.2);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.7, 0, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.7, -r * 0.38, -r * 0.2);
    ctx.quadraticCurveTo(-r * 0.55, -r * 0.05, -r * 0.8, -r * 0.45);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(ctx, -r * 0.45, r * 0.1, r * 0.1, r * 0.28, 0.2);
    faceY = r * 0.28;
    faceR = r * 0.62;
  } else if (kind === 'daisy') {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + phase;
      ctx.fillStyle = i % 2 ? c.petal : c.deep;
      ellipse(ctx, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.42, r * 0.2, a);
    }
    ctx.fillStyle = c.centre;
    ellipse(ctx, 0, 0, r * 0.52, r * 0.52);
    faceR = r * 0.5;
    faceY = r * 0.02;
  } else if (kind === 'rose') {
    ctx.fillStyle = c.deep;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      ellipse(ctx, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.42, r * 0.42);
    }
    ctx.fillStyle = c.petal;
    ellipse(ctx, 0, 0, r * 0.72, r * 0.72);
    ctx.strokeStyle = c.deep;
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -r * 0.32, r * 0.3, 1.05 * Math.PI, 1.95 * Math.PI); ctx.stroke();
    faceY = r * 0.2;
    faceR = r * 0.5;
  } else {
    // sunflower
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + phase;
      ctx.fillStyle = i % 2 ? c.petal : c.deep;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 0.17);
      ctx.quadraticCurveTo(r * 0.95, -r * 0.1, r * 1.05, 0);
      ctx.quadraticCurveTo(r * 0.95, r * 0.1, r * 0.4, r * 0.17);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = c.centre;
    ellipse(ctx, 0, 0, r * 0.56, r * 0.56);
    ctx.fillStyle = 'rgba(150,95,60,0.18)';
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; ellipse(ctx, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, r * 0.05, r * 0.05); }
    faceR = r * 0.52;
    faceY = r * 0.02;
  }
  drawFace(ctx, 0, faceY, faceR, t, phase, mood);
}

// How tall a plant is (in patch sizes) at growth g, so bubbles can sit just above it.
export function plantTop(g) {
  if (g < 1) return 0.08;
  if (g < 2) return 0.11 + 0.11 * (g - 1) + 0.08;
  if (g < 3) return 0.24 + 0.15 * (g - 2) + 0.14;
  return 0.4 + 0.2;
}

// ---------- a whole plant, base at (x, y), sized for a patch of size s ----------
// p: { kind, col, g (0..3), droop (0..1), wilted, phase, side (±1), pop (0..1), wiggle (0..1) }
export function drawPlant(ctx, x, y, s, p, t, reduced) {
  const g = Math.min(p.g, 3);
  const wilt = p.wilted ? 1 : 0;
  const droop = Math.max(p.droop || 0, wilt);
  const side = p.side || 1;
  const sway = reduced ? 0 : Math.sin(t * 1.7 + p.phase * 5) * 0.06 * (1 - droop);
  const wig = reduced ? 0 : Math.sin(t * 40) * 0.12 * (p.wiggle || 0);
  const lean = droop * 0.32 * side + sway + wig;
  const fade = wilt ? 0.85 : droop * 0.3; // droopy stays green-ish; wilted turns straw brown
  const stemCol = mix('#62c77a', '#b9a37a', fade);
  const leafCol = mix('#8fe39c', '#d1bd92', fade);
  const leafDeep = mix('#6fd08a', '#bea67c', fade);

  ctx.save();
  ctx.translate(x, y);

  if (g < 1) {
    // a seed peeking from the soil, with a little shoot appearing
    ctx.fillStyle = '#a5714c';
    ellipse(ctx, 0, -s * 0.014, s * 0.06, s * 0.04, -0.3);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ellipse(ctx, -s * 0.015, -s * 0.025, s * 0.014, s * 0.009, -0.3);
    const k = Math.max(0, (g - 0.35) / 0.65);
    if (k > 0) {
      ctx.strokeStyle = stemCol;
      ctx.lineWidth = Math.max(2, s * 0.022);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 0.01, -s * 0.03); ctx.quadraticCurveTo(s * 0.03, -s * 0.06 * k, s * 0.005, -s * 0.09 * k); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.rotate(lean);
  const stemH = g < 2 ? s * (0.11 + 0.11 * (g - 1)) : g < 3 ? s * (0.24 + 0.15 * (g - 2)) : s * 0.4;
  const pop = p.pop || 0;
  // stem
  ctx.strokeStyle = stemCol;
  ctx.lineWidth = Math.max(3, s * 0.035);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.04 * side, -stemH * 0.5, 0, -stemH);
  ctx.stroke();

  // leaves
  const leaf = (lx, ly, len, ang) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + droop * 0.5 * Math.sign(ang));
    ctx.fillStyle = leafCol;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
    ctx.fill();
    ctx.strokeStyle = leafDeep;
    ctx.lineWidth = Math.max(1, s * 0.008);
    ctx.beginPath(); ctx.moveTo(len * 0.1, 0); ctx.lineTo(len * 0.8, 0); ctx.stroke();
    ctx.restore();
  };
  if (g < 2) {
    const k = g - 1;
    const len = s * (0.09 + 0.05 * k);
    leaf(0, -stemH, len, -0.5);
    leaf(0, -stemH, len, -Math.PI + 0.5);
  } else {
    const len = s * 0.14;
    leaf(0, -stemH * 0.35, len, -0.35);
    leaf(0, -stemH * 0.55, len * 0.9, -Math.PI + 0.35);
  }

  // bud or flower on top
  ctx.translate(0, -stemH);
  ctx.rotate(droop * 0.35 * side);
  if (g >= 2 && g < 3) {
    const k = g - 2;
    const r = s * (0.07 + 0.05 * k);
    const col = PALETTES[p.kind][p.col % PALETTES[p.kind].length];
    ctx.fillStyle = mix(col.petal === '#ffffff' ? '#fff3f8' : col.petal, WILT, wilt * 0.8);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.5);
    ctx.quadraticCurveTo(r * 1.15, -r * 0.3, 0, r * 0.4);
    ctx.quadraticCurveTo(-r * 1.15, -r * 0.3, 0, -r * 1.5);
    ctx.fill();
    ctx.fillStyle = mix(col.deep, WILT, wilt * 0.8);
    ellipse(ctx, r * 0.18, -r * 0.55, r * 0.22, r * 0.7, 0.25);
    // green sepals hugging the bud
    ctx.fillStyle = leafCol;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.35);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.1, 0, r * 0.45);
    ctx.quadraticCurveTo(r * 0.2, r * 0.1, r * 0.85, -r * 0.35);
    ctx.quadraticCurveTo(r * 0.4, r * 0.55, 0, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.4, r * 0.55, -r * 0.85, -r * 0.35);
    ctx.fill();
    if (k > 0.35) drawFace(ctx, 0, -r * 0.35, r * 0.62, t, p.phase, droop > 0.5 ? 'sad' : 'sleepy');
  } else if (g >= 3) {
    const col = PALETTES[p.kind][p.col % PALETTES[p.kind].length];
    const bounce = reduced ? 1 : 1 + Math.sin(pop * Math.PI) * 0.35;
    const r = s * 0.185 * bounce;
    const bob = reduced ? 0 : Math.sin(t * 2.2 + p.phase * 4) * 0.08;
    ctx.rotate(bob);
    drawHead(ctx, p.kind, col, r, t, p.phase, droop > 0.5 ? 'sad' : 'happy', wilt);
  }
  ctx.restore();
}

// ---------- soil patch ----------
export function drawSoil(ctx, cx, cy, rx, ry, wet = 0, empty = false, t = 0) {
  ctx.fillStyle = 'rgba(90,120,60,0.16)';
  ellipse(ctx, cx, cy + ry * 0.28, rx * 1.06, ry * 1.08);
  ctx.fillStyle = mix('#d8ab82', '#b98a63', wet);
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fillStyle = mix('#c39470', '#a2724f', wet);
  ellipse(ctx, cx, cy + ry * 0.12, rx * 0.86, ry * 0.72);
  ctx.strokeStyle = mix('#b2825e', '#8f6243', wet);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.15 + i * ry * 0.26, rx * (0.6 - Math.abs(i) * 0.12), ry * 0.16, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,240,225,0.5)';
  ellipse(ctx, cx - rx * 0.35, cy - ry * 0.45, rx * 0.25, ry * 0.12, -0.1);
  if (empty) {
    // gentle "plant here" sparkle
    const a = 0.35 + 0.2 * Math.sin(t * 3);
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - ry * 0.32, cy); ctx.lineTo(cx + ry * 0.32, cy);
    ctx.moveTo(cx, cy - ry * 0.32); ctx.lineTo(cx, cy + ry * 0.32);
    ctx.stroke();
  }
}

// ---------- sky things ----------
export function drawSun(ctx, x, y, r, t, warm, reduced) {
  const ray = mix('#ffe58a', '#ffb489', warm);
  const disk = mix('#ffe170', '#ffa77a', warm);
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.3);
  glow.addColorStop(0, `rgba(255,236,160,${0.55 - warm * 0.15})`);
  glow.addColorStop(1, 'rgba(255,236,160,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.3, 0, TAU); ctx.fill();
  ctx.save();
  ctx.rotate(reduced ? 0 : t * 0.3);
  ctx.fillStyle = ray;
  for (let i = 0; i < 10; i++) {
    ctx.rotate(TAU / 10);
    ctx.beginPath();
    ctx.ellipse(r * 1.32, 0, r * 0.3, r * 0.13, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = disk;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ellipse(ctx, -r * 0.35, -r * 0.4, r * 0.28, r * 0.16, -0.5);
  drawFace(ctx, 0, r * 0.05, r * 0.75, t, 0.7, warm > 0.75 ? 'sleepy' : 'happy');
  ctx.restore();
}

export function drawCloud(ctx, x, y, s, alpha = 0.9) {
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ellipse(ctx, x, y, s * 0.55, s * 0.32);
  ellipse(ctx, x - s * 0.45, y + s * 0.08, s * 0.36, s * 0.24);
  ellipse(ctx, x + s * 0.45, y + s * 0.1, s * 0.34, s * 0.22);
  ellipse(ctx, x + s * 0.1, y - s * 0.18, s * 0.34, s * 0.28);
}

export function drawFence(ctx, w, y, h) {
  const step = 26;
  ctx.fillStyle = '#fffaf3';
  ctx.strokeStyle = 'rgba(190,150,130,0.35)';
  ctx.lineWidth = 1.5;
  // rails
  for (const ry of [y - h * 0.72, y - h * 0.3]) {
    ctx.beginPath(); ctx.rect(-2, ry, w + 4, h * 0.14); ctx.fill(); ctx.stroke();
  }
  for (let x = 6; x < w + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h + 8);
    ctx.lineTo(x + 8, y - h);
    ctx.lineTo(x + 16, y - h + 8);
    ctx.lineTo(x + 16, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

// ---------- bits of feedback ----------
export function drawBubble(ctx, x, y, r, emoji, ring = 'rgba(120,170,230,0.45)') {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y + r * 0.6);
  ctx.lineTo(x - r * 0.95, y + r * 1.25);
  ctx.lineTo(x - r * 0.05, y + r * 0.9);
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.font = `${Math.round(r * 1.15)}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(emoji, x, y + r * 0.06);
}

// A little watering can tilting in from the top left and sprinkling. k: 1 → 0 as it finishes.
export function drawCan(ctx, x, y, s, k, reduced) {
  const tilt = -0.15 - 0.45 * Math.min(1, (1 - k) * 4);
  ctx.save();
  ctx.translate(x - s * 0.2, y - s * 0.42);
  ctx.globalAlpha = Math.min(1, k * 4);
  ctx.save();
  ctx.rotate(-tilt);
  // spout
  ctx.strokeStyle = '#7cc8f5';
  ctx.lineWidth = s * 0.045;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s * 0.08, s * 0.02); ctx.lineTo(s * 0.24, -s * 0.07); ctx.stroke();
  ctx.fillStyle = '#7cc8f5';
  ctx.beginPath(); ctx.ellipse(s * 0.255, -s * 0.08, s * 0.04, s * 0.03, -0.5, 0, TAU); ctx.fill();
  // handle
  ctx.strokeStyle = '#ffa6cc';
  ctx.lineWidth = s * 0.035;
  ctx.beginPath(); ctx.arc(-s * 0.03, -s * 0.06, s * 0.09, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  // body
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.moveTo(-s * 0.13, -s * 0.06);
  ctx.lineTo(s * 0.1, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.12, s * 0.08, s * 0.08, s * 0.08);
  ctx.lineTo(-s * 0.11, s * 0.08);
  ctx.quadraticCurveTo(-s * 0.15, s * 0.08, -s * 0.13, -s * 0.06);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ellipse(ctx, -s * 0.07, -s * 0.01, s * 0.022, s * 0.045);
  ctx.fillStyle = '#ffa6cc';
  ellipse(ctx, s * 0.0, s * 0.015, s * 0.03, s * 0.03);
  ctx.restore();
  ctx.restore();
  // droplets falling from the spout to the soil
  if (!reduced) {
    ctx.fillStyle = '#7cc8f5';
    for (let i = 0; i < 6; i++) {
      const ph = ((1 - k) * 3 + i / 6) % 1;
      const dx = x + s * 0.02 + (i % 3 - 1) * s * 0.035 + ph * s * 0.04;
      const dy = y - s * 0.46 + ph * s * 0.46;
      ctx.globalAlpha = Math.min(1, k * 3) * (1 - ph * 0.4);
      ellipse(ctx, dx, dy, s * 0.012, s * 0.02);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- the bouquet (finish card) ----------
export function drawBouquet(ctx, cx, cy, s, flowers, t, reduced) {
  // flowers: [{ kind, col }]
  const n = Math.max(1, flowers.length);
  // stems behind the wrap
  ctx.strokeStyle = '#62c77a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const spots = [];
  for (let i = 0; i < n; i++) {
    const row = i < 5 ? 0 : i < 9 ? 1 : 2;
    const inRow = row === 0 ? Math.min(n, 5) : row === 1 ? Math.min(n - 5, 4) : n - 9;
    const idx = row === 0 ? i : row === 1 ? i - 5 : i - 9;
    const spread = s * (0.62 - row * 0.12);
    const fx = cx + (inRow === 1 ? 0 : (idx / (inRow - 1) - 0.5) * spread * 2);
    const fy = cy - s * (0.3 + row * 0.2) + Math.abs(fx - cx) * 0.25;
    spots.push({ x: fx, y: fy });
    ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.45); ctx.lineTo(fx, fy); ctx.stroke();
  }
  // leaves peeking out
  ctx.fillStyle = '#8fe39c';
  for (const s2 of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + s2 * s * 0.28, cy - s * 0.02);
    ctx.rotate(s2 * 0.9);
    ellipse(ctx, 0, -s * 0.12, s * 0.07, s * 0.18);
    ctx.restore();
  }
  // flower heads, back rows first
  for (let i = spots.length - 1; i >= 0; i--) {
    const f = flowers[i] || { kind: 'tulip', col: 0 };
    const col = PALETTES[f.kind][f.col % PALETTES[f.kind].length];
    ctx.save();
    ctx.translate(spots[i].x, spots[i].y);
    ctx.rotate(reduced ? 0 : Math.sin(t * 1.8 + i) * 0.08);
    drawHead(ctx, f.kind, col, s * 0.15, t, i * 0.37, 'happy');
    ctx.restore();
  }
  // paper wrap
  ctx.fillStyle = '#ffd3e6';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.48, cy - s * 0.05);
  ctx.lineTo(cx + s * 0.48, cy - s * 0.05);
  ctx.lineTo(cx + s * 0.08, cy + s * 0.7);
  ctx.lineTo(cx - s * 0.08, cy + s * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffc0dc';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.48, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.1, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.03, cy + s * 0.7);
  ctx.lineTo(cx - s * 0.08, cy + s * 0.7);
  ctx.closePath();
  ctx.fill();
  // little hearts on the paper
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const [hx, hy] of [[-0.2, 0.12], [0.18, 0.2], [0.02, 0.36]]) heart(ctx, cx + hx * s, cy + hy * s, s * 0.035);
  // bow
  ctx.fillStyle = '#ff7fb2';
  const by = cy + s * 0.38;
  ellipse(ctx, cx - s * 0.1, by, s * 0.1, s * 0.06, 0.3);
  ellipse(ctx, cx + s * 0.1, by, s * 0.1, s * 0.06, -0.3);
  ctx.strokeStyle = '#ff7fb2';
  ctx.lineWidth = s * 0.03;
  ctx.beginPath(); ctx.moveTo(cx, by); ctx.lineTo(cx - s * 0.08, by + s * 0.17); ctx.moveTo(cx, by); ctx.lineTo(cx + s * 0.09, by + s * 0.16); ctx.stroke();
  ctx.fillStyle = '#ff9cc6';
  ellipse(ctx, cx, by, s * 0.04, s * 0.04);
}

export function heart(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.fill();
}
