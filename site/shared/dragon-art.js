// Tiny Arcade shared art: the chubby pastel dragon (Save the Dragon, Dragon Nest).
// drawDragon(ctx, x, y, R, opts) draws it facing right, mirrored when `angle` points left.
// opts: angle, t (seconds), hurt 0..1 (redder), open (mouth), fainted, flash 0..1,
//       skin / wing / belly (hex colours, default lilac / pink / white), still (no bob).
import { clamp, reducedMotion as reduced } from '/shared/kit.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ANGRY_RED = hex('#ff5a6e');

function ellipse(c2, x, y, rx, ry, rot = 0) { c2.beginPath(); c2.ellipse(x, y, rx, ry, rot, 0, 6.283); c2.fill(); }

export function drawDragon(c2, x, y, R, {
  angle = 0, t = 0, hurt = 0, open = false, fainted = false, flash = 0,
  skin: skinHex = '#c7b2ff', wing: wingHex = '#ffc2e0', belly: bellyHex = '#fff0f7', still = false,
} = {}) {
  const face = Math.cos(angle) < 0 ? -1 : 1;
  const tilt = clamp(Math.sin(angle) * face, -0.6, 0.6) * 0.45; // head tips toward the aim
  const skin = mix(hex(skinHex), ANGRY_RED, clamp(hurt + flash * 0.6, 0, 1)); // redder as it gets hurt, flashes on a hit
  const skinDark = mix(skin, [90, 60, 140], 0.18);
  const belly = mix(hex(bellyHex), hex('#ffd0d6'), hurt);
  const bob = reduced || fainted || still ? 0 : Math.sin(t * 2.4) * R * 0.04;
  c2.save();
  c2.translate(x, y + bob + (fainted ? R * 0.15 : 0));
  c2.scale(face, 1);
  if (fainted) c2.rotate(-0.25);

  // tail with a heart tip
  c2.strokeStyle = rgb(skinDark);
  c2.lineWidth = R * 0.28;
  c2.lineCap = 'round';
  c2.beginPath();
  c2.moveTo(-R * 0.6, R * 0.45);
  const sway = reduced ? 0 : Math.sin(t * 3) * R * 0.12;
  c2.quadraticCurveTo(-R * 1.45, R * 0.55, -R * 1.35, -R * 0.1 + sway);
  c2.stroke();
  c2.fillStyle = '#ff8cc0';
  c2.save();
  c2.translate(-R * 1.35, -R * 0.22 + sway);
  c2.rotate(-0.3);
  c2.beginPath();
  const hs = R * 0.2;
  c2.moveTo(0, hs * 0.9);
  c2.bezierCurveTo(-hs * 1.4, -hs * 0.2, -hs * 0.5, -hs * 1.2, 0, -hs * 0.4);
  c2.bezierCurveTo(hs * 0.5, -hs * 1.2, hs * 1.4, -hs * 0.2, 0, hs * 0.9);
  c2.fill();
  c2.restore();

  // wings
  const flap = reduced || fainted ? 0 : Math.sin(t * 7) * 0.28;
  c2.fillStyle = wingHex;
  for (const [ox, sc] of [[-R * 0.35, 1], [-R * 0.1, 0.85]]) {
    c2.save();
    c2.translate(ox, -R * 0.45);
    c2.rotate(-0.7 + flap * sc);
    c2.beginPath();
    c2.moveTo(0, 0);
    c2.quadraticCurveTo(-R * 0.2, -R * 1.0 * sc, -R * 0.85 * sc, -R * 0.7 * sc);
    c2.quadraticCurveTo(-R * 0.6 * sc, -R * 0.35 * sc, -R * 0.75 * sc, -R * 0.05);
    c2.quadraticCurveTo(-R * 0.35 * sc, -R * 0.1, 0, 0);
    c2.fill();
    c2.restore();
  }

  // feet + body + belly
  c2.fillStyle = rgb(skinDark);
  ellipse(c2, -R * 0.4, R * 0.88, R * 0.26, R * 0.16);
  ellipse(c2, R * 0.3, R * 0.9, R * 0.26, R * 0.16);
  c2.fillStyle = rgb(skin);
  ellipse(c2, 0, R * 0.25, R * 0.82, R * 0.75);
  c2.fillStyle = rgb(belly);
  ellipse(c2, R * 0.15, R * 0.38, R * 0.48, R * 0.5);
  c2.fillStyle = 'rgba(255,255,255,0.35)';
  ellipse(c2, -R * 0.3, -R * 0.1, R * 0.22, R * 0.13, -0.6);

  // head
  c2.save();
  c2.translate(R * 0.5, -R * 0.55);
  c2.rotate(tilt);
  // spikes along the back of the head
  c2.fillStyle = '#ffd36e';
  for (let i = 0; i < 3; i++) {
    c2.beginPath();
    const a = -2.2 - i * 0.45;
    const bx = Math.cos(a) * R * 0.6;
    const by = Math.sin(a) * R * 0.55;
    c2.moveTo(bx - R * 0.1, by + R * 0.05);
    c2.lineTo(bx * 1.35, by * 1.35);
    c2.lineTo(bx + R * 0.1, by + R * 0.08);
    c2.fill();
  }
  c2.fillStyle = rgb(skin);
  ellipse(c2, 0, 0, R * 0.62, R * 0.56);
  ellipse(c2, R * 0.45, R * 0.12, R * 0.38, R * 0.3); // snout
  // horns
  c2.fillStyle = '#ffe89a';
  for (const hx of [-R * 0.2, R * 0.12]) {
    c2.beginPath();
    c2.moveTo(hx - R * 0.1, -R * 0.42);
    c2.quadraticCurveTo(hx - R * 0.05, -R * 0.85, hx + R * 0.08, -R * 0.78);
    c2.quadraticCurveTo(hx + R * 0.04, -R * 0.55, hx + R * 0.1, -R * 0.4);
    c2.fill();
  }
  // nostrils
  c2.fillStyle = rgb(skinDark);
  ellipse(c2, R * 0.66, R * 0.02, R * 0.04, R * 0.03);
  ellipse(c2, R * 0.52, R * 0.0, R * 0.04, R * 0.03);
  // cheek
  c2.fillStyle = `rgba(255,110,160,${0.45 + 0.35 * hurt})`;
  ellipse(c2, R * 0.1, R * 0.25, R * 0.13, R * 0.08);
  // eye
  const ex = R * 0.08;
  const ey = -R * 0.1;
  if (fainted) {
    c2.strokeStyle = '#2b2140';
    c2.lineWidth = R * 0.06;
    const e = R * 0.1;
    c2.beginPath(); c2.moveTo(ex - e, ey - e); c2.lineTo(ex + e, ey + e); c2.moveTo(ex + e, ey - e); c2.lineTo(ex - e, ey + e); c2.stroke();
  } else {
    const blink = !reduced && (t % 3.7) < 0.12;
    if (blink) {
      c2.strokeStyle = '#2b2140';
      c2.lineWidth = R * 0.05;
      c2.beginPath(); c2.moveTo(ex - R * 0.12, ey); c2.quadraticCurveTo(ex, ey + R * 0.07, ex + R * 0.12, ey); c2.stroke();
    } else {
      c2.fillStyle = '#2b2140';
      ellipse(c2, ex, ey, R * 0.15, R * 0.18);
      c2.fillStyle = '#fff';
      ellipse(c2, ex + R * 0.05, ey - R * 0.07, R * 0.06, R * 0.06);
      ellipse(c2, ex - R * 0.05, ey + R * 0.06, R * 0.025, R * 0.025);
    }
    if (hurt > 0.5) { // worried brow + a sweat drop when badly hurt
      c2.strokeStyle = '#2b2140';
      c2.lineWidth = R * 0.04;
      c2.beginPath(); c2.moveTo(ex - R * 0.14, ey - R * 0.3); c2.lineTo(ex + R * 0.12, ey - R * 0.24); c2.stroke();
      c2.fillStyle = '#7fd0ff';
      c2.beginPath();
      c2.moveTo(-R * 0.38, -R * 0.3);
      c2.quadraticCurveTo(-R * 0.48, -R * 0.12, -R * 0.38, -R * 0.08);
      c2.quadraticCurveTo(-R * 0.28, -R * 0.12, -R * 0.38, -R * 0.3);
      c2.fill();
    }
  }
  // mouth
  c2.fillStyle = '#b0436b';
  if (open) ellipse(c2, R * 0.72, R * 0.28, R * 0.14, R * 0.1);
  else {
    c2.strokeStyle = '#6a3a5a';
    c2.lineWidth = R * 0.04;
    c2.beginPath(); c2.moveTo(R * 0.5, R * 0.3); c2.quadraticCurveTo(R * 0.62, R * 0.38, R * 0.74, R * 0.3); c2.stroke();
  }
  c2.restore(); // head

  c2.restore();
}
