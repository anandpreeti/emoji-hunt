// Penguin Slide art: the chubby penguin, the cosy igloo and the obstacles, all drawn on canvas.
// drawPenguin(ctx, x, y, R, opts) draws it standing on (x, y) (its feet), facing right.
import { reducedMotion as reduced } from '/shared/kit.js';

const TAU = Math.PI * 2;
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); }

const BACK = '#4f5f94';
const BACK_HI = '#6c7cb3';
const BELLY = '#fffaf3';
const ORANGE = '#ffb24d';
const SCARF = '#ff8fb8';
const SCARF_STRIPE = '#ffe1ec';

// opts: t (seconds), tilt (radians, leans with the slope), air (true while hopping),
//       flap 0..1 (how hard the flippers flap), dizzy (failed), blink (hide every other frame
//       while safe after a bump), waddle (phase, for walking into the igloo), wave (menu), scale.
export function drawPenguin(c, x, y, R, {
  t = 0, tilt = 0, air = false, flap = 0.3, dizzy = false, waddle = null, wave = false, alpha = 1, squash = 0,
} = {}) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(tilt);
  if (waddle !== null && !reduced) c.rotate(Math.sin(waddle) * 0.12);
  c.scale(1 + squash * 0.18, 1 - squash * 0.18); // a little squish when it lands

  // scarf tail streaming behind in the wind (two soft strips with a fringe)
  const wind = reduced ? 0 : Math.sin(t * 9) * R * 0.07;
  c.strokeStyle = SCARF;
  c.lineCap = 'round';
  c.lineWidth = R * 0.2;
  for (const [dy, len, ph] of [[0, 1.0, 0], [R * 0.14, 0.75, 1.4]]) {
    const w2 = reduced ? 0 : Math.sin(t * 9 + ph) * R * 0.08;
    c.beginPath();
    c.moveTo(-R * 0.55, -R * 0.98 + dy);
    c.quadraticCurveTo(-R * (0.6 + len * 0.45), -R * 1.08 + dy + w2, -R * (0.55 + len), -R * 0.98 + dy - w2);
    c.stroke();
  }
  c.fillStyle = SCARF_STRIPE;
  ell(c, -R * 1.25, -R * 1.0 - wind, R * 0.05, R * 0.08);
  ell(c, -R * 0.95, -R * 0.98 + wind * 0.5, R * 0.05, R * 0.08);

  // far flipper (behind the body)
  const beat = air ? Math.sin(t * 26) : Math.sin(t * 7);
  const f = reduced ? 0 : beat * (0.25 + flap * 0.6);
  c.fillStyle = BACK;
  c.save();
  c.translate(R * 0.55, -R * 1.0);
  c.rotate(-0.5 - f * 0.8 - (wave ? 1.6 + Math.sin(t * 8) * 0.4 : 0));
  ell(c, 0, R * 0.35, R * 0.16, R * 0.42);
  c.restore();

  // feet
  const step = waddle !== null && !reduced ? Math.sin(waddle) * R * 0.1 : 0;
  c.fillStyle = ORANGE;
  ell(c, R * 0.05, -R * 0.05 - Math.max(0, step), R * 0.3, R * 0.13);
  ell(c, R * 0.5, -R * 0.03 - Math.max(0, -step), R * 0.3, R * 0.13);

  // body: a chubby egg
  c.fillStyle = BACK;
  ell(c, R * 0.05, -R * 1.02, R * 0.84, R * 1.02);
  c.fillStyle = BACK_HI; // soft shine on the back
  ell(c, -R * 0.45, -R * 1.35, R * 0.16, R * 0.32, 0.35);
  // tuft on top
  c.strokeStyle = BACK;
  c.lineWidth = R * 0.07;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(R * 0.02, -R * 1.98);
  c.quadraticCurveTo(R * 0.05, -R * 2.28, R * 0.28, -R * 2.22);
  c.moveTo(R * 0.1, -R * 2.0);
  c.quadraticCurveTo(R * 0.25, -R * 2.18, R * 0.36, -R * 2.08);
  c.stroke();

  // white belly + heart-shaped face mask
  c.fillStyle = BELLY;
  ell(c, R * 0.24, -R * 0.82, R * 0.6, R * 0.76);
  ell(c, R * 0.1, -R * 1.5, R * 0.3, R * 0.3);
  ell(c, R * 0.5, -R * 1.48, R * 0.28, R * 0.29);
  ell(c, R * 0.3, -R * 1.28, R * 0.42, R * 0.25);

  // scarf band round the neck
  c.fillStyle = SCARF;
  c.beginPath();
  c.ellipse(R * 0.06, -R * 0.98, R * 0.8, R * 0.15, 0.05, 0, TAU);
  c.fill();
  c.fillStyle = SCARF_STRIPE;
  for (const sx of [-0.42, 0.06, 0.54]) ell(c, R * sx, -R * 0.98 + R * sx * 0.05, R * 0.06, R * 0.11, 0.2);
  c.fillStyle = 'rgba(255,255,255,0.35)'; // soft knit shine
  ell(c, R * 0.1, -R * 1.04, R * 0.5, R * 0.04, 0.05);

  // eyes
  const blinking = !reduced && !dizzy && (t % 3.3) < 0.12;
  for (const [ex, ey, s] of [[R * 0.13, -R * 1.52, 1], [R * 0.5, -R * 1.5, 0.88]]) {
    if (dizzy) { // little spirals
      c.strokeStyle = '#2b2140';
      c.lineWidth = R * 0.045;
      c.beginPath();
      for (let a = 0; a < 9; a += 0.4) {
        const rr = (a / 9) * R * 0.13 * s;
        const px = ex + Math.cos(a + t * 6) * rr;
        const py = ey + Math.sin(a + t * 6) * rr;
        if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    } else if (blinking) {
      c.strokeStyle = '#2b2140';
      c.lineWidth = R * 0.05;
      c.beginPath(); c.moveTo(ex - R * 0.11 * s, ey); c.quadraticCurveTo(ex, ey + R * 0.08, ex + R * 0.11 * s, ey); c.stroke();
    } else {
      c.fillStyle = '#2b2140';
      ell(c, ex, ey, R * 0.13 * s, R * 0.17 * s);
      c.fillStyle = '#fff';
      ell(c, ex + R * 0.045 * s, ey - R * 0.07 * s, R * 0.055 * s, R * 0.055 * s);
      ell(c, ex - R * 0.04 * s, ey + R * 0.06 * s, R * 0.025 * s, R * 0.025 * s);
    }
  }
  // rosy cheeks
  c.fillStyle = 'rgba(255, 120, 165, 0.55)';
  ell(c, R * 0.02, -R * 1.3, R * 0.12, R * 0.07);
  ell(c, R * 0.66, -R * 1.29, R * 0.1, R * 0.065);
  // beak
  c.fillStyle = ORANGE;
  c.beginPath();
  c.moveTo(R * 0.36, -R * 1.42);
  c.quadraticCurveTo(R * 0.62, -R * 1.42, R * 0.7, -R * 1.34);
  c.quadraticCurveTo(R * 0.55, -R * 1.26, R * 0.36, -R * 1.32);
  c.fill();
  if (dizzy) { // a little "o" of surprise under the beak
    c.fillStyle = '#c0567f';
    ell(c, R * 0.42, -R * 1.2, R * 0.05, R * 0.04);
  }

  // near flipper (in front of the body)
  c.fillStyle = BACK;
  c.save();
  c.translate(-R * 0.3, -R * 0.98);
  c.rotate(0.35 + f);
  ell(c, 0, R * 0.38, R * 0.17, R * 0.44);
  c.restore();

  // dizzy stars circling the head
  if (dizzy) {
    c.fillStyle = '#ffd36e';
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + (i * TAU) / 3;
      drawStar(c, R * 0.2 + Math.cos(a) * R * 0.7, -R * 2.25 + Math.sin(a) * R * 0.2, R * 0.13);
    }
  }
  c.restore();
}

function drawStar(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

// A cosy igloo sitting on (x, y) (the middle of its base), with warm light in the door.
// glow 0..1 makes the light pulse brighter (when the penguin is home).
export function drawIgloo(c, x, y, R, { t = 0, glow = 0 } = {}) {
  c.save();
  c.translate(x, y);
  // soft snow drift around the base
  c.fillStyle = 'rgba(140, 170, 230, 0.18)';
  ell(c, 0, 0, R * 1.35, R * 0.18);
  // warm glow on the snow in front of the door
  const pulse = reduced ? 0.5 : 0.5 + Math.sin(t * 2.2) * 0.12;
  const gl = c.createRadialGradient(-R * 0.62, -R * 0.2, 0, -R * 0.62, -R * 0.2, R * (0.9 + glow * 0.5));
  gl.addColorStop(0, `rgba(255, 214, 120, ${0.55 * pulse + glow * 0.3})`);
  gl.addColorStop(1, 'rgba(255, 214, 120, 0)');
  c.fillStyle = gl;
  ell(c, -R * 0.62, -R * 0.2, R * (0.9 + glow * 0.5), R * (0.9 + glow * 0.5));

  // dome
  const dome = c.createLinearGradient(0, -R, 0, 0);
  dome.addColorStop(0, '#ffffff');
  dome.addColorStop(1, '#dde9ff');
  c.fillStyle = dome;
  c.beginPath();
  c.ellipse(0, 0, R, R * 0.95, 0, Math.PI, TAU);
  c.fill();
  // ice-block lines
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(150, 175, 230, 0.55)';
  c.lineWidth = Math.max(1.5, R * 0.025);
  for (let i = 1; i < 4; i++) {
    const yy = -R * 0.95 + i * R * 0.25;
    c.beginPath(); c.moveTo(-R, yy); c.lineTo(R, yy); c.stroke();
    const off = i % 2 ? 0 : R * 0.17;
    for (let k = -3; k <= 3; k++) {
      c.beginPath(); c.moveTo(k * R * 0.34 + off, yy); c.lineTo(k * R * 0.34 + off, yy + R * 0.25); c.stroke();
    }
  }
  c.restore();
  // shine
  c.fillStyle = 'rgba(255,255,255,0.8)';
  ell(c, R * 0.35, -R * 0.68, R * 0.18, R * 0.07, -0.5);

  // entrance tunnel (faces left, towards the penguin)
  c.fillStyle = '#f4f8ff';
  c.beginPath();
  c.moveTo(-R * 1.0, 0);
  c.lineTo(-R * 1.0, -R * 0.32);
  c.quadraticCurveTo(-R * 0.95, -R * 0.62, -R * 0.62, -R * 0.62);
  c.quadraticCurveTo(-R * 0.35, -R * 0.62, -R * 0.3, -R * 0.4);
  c.lineTo(-R * 0.3, 0);
  c.fill();
  c.strokeStyle = 'rgba(150, 175, 230, 0.6)';
  c.lineWidth = Math.max(1.5, R * 0.025);
  c.stroke();
  // warm doorway
  const door = c.createLinearGradient(0, -R * 0.5, 0, 0);
  door.addColorStop(0, '#ffcf6e');
  door.addColorStop(1, '#ff9f5a');
  c.fillStyle = door;
  c.beginPath();
  c.moveTo(-R * 0.86, 0);
  c.lineTo(-R * 0.86, -R * 0.26);
  c.quadraticCurveTo(-R * 0.84, -R * 0.48, -R * 0.65, -R * 0.48);
  c.quadraticCurveTo(-R * 0.46, -R * 0.48, -R * 0.44, -R * 0.26);
  c.lineTo(-R * 0.44, 0);
  c.fill();
  c.fillStyle = `rgba(255, 248, 210, ${0.35 + glow * 0.4})`;
  ell(c, -R * 0.65, -R * 0.2, R * 0.12, R * 0.14);

  // a little round window with light
  c.fillStyle = '#ffd98a';
  ell(c, R * 0.45, -R * 0.42, R * 0.12, R * 0.12);
  c.strokeStyle = '#ffffff';
  c.lineWidth = Math.max(2, R * 0.04);
  c.beginPath(); c.arc(R * 0.45, -R * 0.42, R * 0.12, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(R * 0.33, -R * 0.42); c.lineTo(R * 0.57, -R * 0.42); c.moveTo(R * 0.45, -R * 0.54); c.lineTo(R * 0.45, -R * 0.3); c.stroke();

  // a tiny pink flag on top
  c.strokeStyle = '#b9a6d9';
  c.lineWidth = Math.max(2, R * 0.03);
  c.beginPath(); c.moveTo(R * 0.05, -R * 0.94); c.lineTo(R * 0.05, -R * 1.32); c.stroke();
  const fw = reduced ? 0 : Math.sin(t * 5) * R * 0.04;
  c.fillStyle = '#ff8fb8';
  c.beginPath();
  c.moveTo(R * 0.05, -R * 1.32);
  c.quadraticCurveTo(R * 0.2, -R * 1.3 + fw, R * 0.32, -R * 1.24);
  c.quadraticCurveTo(R * 0.2, -R * 1.18 - fw, R * 0.05, -R * 1.14);
  c.fill();
  c.restore();
}

// A round snowball resting on the ground at (x, y), rolling with `spin`.
export function drawSnowball(c, x, y, r, spin = 0) {
  c.fillStyle = 'rgba(120, 150, 210, 0.22)';
  ell(c, x, y, r * 0.95, r * 0.22);
  const gr = c.createRadialGradient(x - r * 0.35, y - r * 1.35, r * 0.2, x, y - r, r * 1.1);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.7, '#eef4ff');
  gr.addColorStop(1, '#c9d9f7');
  c.fillStyle = gr;
  ell(c, x, y - r, r, r);
  c.fillStyle = 'rgba(160, 185, 235, 0.55)'; // lumps that roll round
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    ell(c, x + Math.cos(a) * r * 0.55, y - r + Math.sin(a) * r * 0.55, r * 0.13, r * 0.1, a);
  }
  c.fillStyle = 'rgba(255,255,255,0.9)';
  ell(c, x - r * 0.4, y - r * 1.45, r * 0.18, r * 0.11, -0.5);
}

// A little ice block resting on the ground at (x, y), w × h.
export function drawIceBlock(c, x, y, w, h) {
  c.fillStyle = 'rgba(120, 150, 210, 0.22)';
  ell(c, x, y, w * 0.6, w * 0.13);
  const r = Math.min(10, w * 0.22);
  const gr = c.createLinearGradient(x - w / 2, y - h, x + w / 2, y);
  gr.addColorStop(0, '#e6f8ff');
  gr.addColorStop(1, '#9fdcff');
  c.fillStyle = gr;
  c.beginPath();
  c.roundRect(x - w / 2, y - h, w, h, r);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.75)'; // shine streaks
  c.beginPath(); c.roundRect(x - w / 2 + 6, y - h + 6, 5, h * 0.45, 3); c.fill();
  c.beginPath(); c.roundRect(x - w / 2 + 14, y - h + 6, 3, h * 0.25, 2); c.fill();
  c.fillStyle = '#ffffff'; // snow cap
  c.beginPath();
  c.moveTo(x - w / 2 + 2, y - h + 4);
  c.quadraticCurveTo(x - w / 2, y - h - 5, x, y - h - 4);
  c.quadraticCurveTo(x + w / 2, y - h - 5, x + w / 2 - 2, y - h + 4);
  c.quadraticCurveTo(x + w * 0.2, y - h + 8, x, y - h + 4);
  c.quadraticCurveTo(x - w * 0.2, y - h + 8, x - w / 2 + 2, y - h + 4);
  c.fill();
}
