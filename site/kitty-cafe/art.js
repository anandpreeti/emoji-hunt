// Kitty Café art: chibi cats drawn on canvas, their thought bubbles and patience hearts.
// drawCat(ctx, x, y, R, opts): (x, y) is the centre of the head, R the head radius. The body
// sits below the head; the café counter is drawn over it, then drawPaws() puts the front paws
// on the counter.
import { reducedMotion as reduced } from '/shared/kit.js';

export const FURS = {
  cream: { base: '#fde9c9', dark: '#efcf9e', line: '#e9bf8f', ear: '#ffc4d0', muzzle: '#fffaf1', eye: '#7a5a3a' },
  grey: { base: '#d3d6e4', dark: '#a9aec6', line: '#a3a8c2', ear: '#ffc4d6', muzzle: '#f4f5fb', eye: '#4f7fa8' },
  ginger: { base: '#ffc78f', dark: '#f39a58', line: '#ee9a5e', ear: '#ffb7c2', muzzle: '#fff3e3', eye: '#5f8f3a', stripes: true },
  lilac: { base: '#dccbf7', dark: '#b9a2ea', line: '#b39de6', ear: '#ffc4e4', muzzle: '#f7f1ff', eye: '#8a5fc0' },
  calico: { base: '#fffaf3', dark: '#e9ddd0', line: '#dbbfae', ear: '#ffc4d0', muzzle: '#ffffff', eye: '#a86a3a', patches: ['#ffb36e', '#8f8597'] },
};
export const FUR_NAMES = Object.keys(FURS);
export const COLLARS = ['#ff8fb8', '#7fd0ff', '#8fe3b0', '#ffd36e', '#c7a6ff'];

const TAU = Math.PI * 2;
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); }

// Rounded triangle ear. side = -1 left, 1 right. twitch 0..1 flicks it outward.
function ear(c, R, side, fur, droop, twitch) {
  c.save();
  c.translate(side * R * 0.62, -R * 0.55);
  c.rotate(side * (0.18 + droop * 0.55 + twitch * 0.35));
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-R * 0.36, R * 0.1);
  c.lineTo(side * R * 0.06, -R * 0.6);
  c.lineTo(R * 0.36, R * 0.1);
  c.closePath();
  c.strokeStyle = fur.line;
  c.lineWidth = R * 0.3;
  c.stroke();
  c.fillStyle = fur.base;
  c.strokeStyle = fur.base;
  c.lineWidth = R * 0.18;
  c.fill();
  c.stroke();
  c.fillStyle = fur.ear;
  c.beginPath();
  c.moveTo(-R * 0.2, R * 0.08);
  c.lineTo(side * R * 0.05, -R * 0.4);
  c.lineTo(R * 0.2, R * 0.08);
  c.closePath();
  c.fill();
  c.restore();
}

function headPath(c, R) {
  c.beginPath();
  c.ellipse(0, 0, R * 1.12, R * 0.94, 0, 0, TAU);
}

export function drawCat(c, x, y, R, {
  fur = FURS.cream, collar = COLLARS[0], t = 0, mood = 'wait', worry = 0, twitch = [0, 0],
  blink = false, tail = 0, purr = 0, look = 0,
} = {}) {
  const happy = mood === 'happy';
  const grumpy = mood === 'grumpy';
  const wiggle = !reduced && purr > 0 ? Math.sin(t * 60) * R * 0.025 * purr : 0;
  c.save();
  c.translate(x + wiggle, y);

  // tail: swishes up behind the body
  const sw = reduced ? 0 : Math.sin(t * (grumpy ? 9 : 2.6) + tail) * (grumpy ? 0.5 : 0.35);
  c.save();
  c.translate(R * 0.55, R * 1.55);
  c.rotate(sw);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(R * 0.8, -R * 0.1, R * 0.9, -R * 0.9, R * 0.55, -R * 1.25);
  c.strokeStyle = fur.line;
  c.lineWidth = R * 0.44;
  c.stroke();
  c.strokeStyle = fur.base;
  c.lineWidth = R * 0.32;
  c.stroke();
  if (fur.stripes || fur.patches) {
    c.strokeStyle = fur.stripes ? fur.dark : fur.patches[1];
    c.beginPath();
    c.moveTo(R * 0.66, -R * 1.05);
    c.lineTo(R * 0.55, -R * 1.25);
    c.stroke();
  }
  c.restore();

  // body (mostly behind the counter) + chest fluff + collar
  c.beginPath();
  c.ellipse(0, R * 1.35, R * 0.86, R * 0.78, 0, 0, TAU);
  c.strokeStyle = fur.line;
  c.lineWidth = R * 0.12;
  c.stroke();
  c.fillStyle = fur.base;
  c.fill();
  c.fillStyle = fur.muzzle;
  ell(c, 0, R * 1.25, R * 0.42, R * 0.4);
  c.fillStyle = collar;
  c.beginPath();
  c.ellipse(0, R * 0.86, R * 0.62, R * 0.16, 0, 0.15, Math.PI - 0.15);
  c.lineWidth = R * 0.14;
  c.strokeStyle = collar;
  c.stroke();
  c.fillStyle = '#ffd84d';
  ell(c, 0, R * 1.06, R * 0.13, R * 0.13);
  c.fillStyle = '#e6a92e';
  ell(c, 0, R * 1.1, R * 0.04, R * 0.03);

  // ears
  const droop = grumpy ? 0.9 : worry * 0.5;
  ear(c, R, -1, fur, droop, twitch[0]);
  ear(c, R, 1, fur, droop, twitch[1]);

  // head + markings (clipped to the head)
  headPath(c, R);
  c.strokeStyle = fur.line;
  c.lineWidth = R * 0.12;
  c.stroke();
  c.fillStyle = fur.base;
  c.fill();
  c.save();
  headPath(c, R);
  c.clip();
  if (fur.patches) {
    c.fillStyle = fur.patches[0];
    ell(c, -R * 0.85, -R * 0.55, R * 0.75, R * 0.6, 0.4);
    c.fillStyle = fur.patches[1];
    ell(c, R * 0.95, -R * 0.2, R * 0.5, R * 0.55, -0.3);
  }
  if (fur.stripes) {
    c.fillStyle = fur.dark;
    for (const [sx, h] of [[-0.24, 0.32], [0, 0.4], [0.24, 0.32]]) {
      c.beginPath();
      c.ellipse(sx * R, -R * 0.86, R * 0.07, h * R, 0, 0, TAU);
      c.fill();
    }
    ell(c, -R * 1.12, R * 0.05, R * 0.2, R * 0.06, 0.2);
    ell(c, R * 1.12, R * 0.05, R * 0.2, R * 0.06, -0.2);
  }
  // soft shading at the bottom of the head
  c.fillStyle = 'rgba(160, 90, 120, 0.08)';
  ell(c, 0, R * 0.95, R * 1.2, R * 0.35);
  c.restore();
  c.fillStyle = 'rgba(255,255,255,0.45)';
  ell(c, -R * 0.45, -R * 0.55, R * 0.28, R * 0.13, -0.4);

  // muzzle
  c.fillStyle = fur.muzzle;
  ell(c, -R * 0.2, R * 0.4, R * 0.28, R * 0.22);
  ell(c, R * 0.2, R * 0.4, R * 0.28, R * 0.22);

  // blush
  c.fillStyle = `rgba(255, 120, 160, ${happy ? 0.6 : 0.42})`;
  ell(c, -R * 0.7, R * 0.3, R * 0.17, R * 0.1);
  ell(c, R * 0.7, R * 0.3, R * 0.17, R * 0.1);

  // eyes
  const ex = R * 0.42;
  const ey = R * 0.02;
  const ink = '#33263f';
  c.lineCap = 'round';
  if (happy) { // ^ ^ closed, content eyes
    c.strokeStyle = ink;
    c.lineWidth = R * 0.09;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * ex - R * 0.17, ey + R * 0.05);
      c.quadraticCurveTo(s * ex, ey - R * 0.2, s * ex + R * 0.17, ey + R * 0.05);
      c.stroke();
    }
  } else if (grumpy) { // flat, half-closed eyes and cross brows
    for (const s of [-1, 1]) {
      c.save();
      c.beginPath();
      c.rect(s * ex - R * 0.3, ey - R * 0.02, R * 0.6, R * 0.4);
      c.clip();
      c.fillStyle = ink;
      ell(c, s * ex, ey, R * 0.19, R * 0.2);
      c.restore();
      c.strokeStyle = ink;
      c.lineWidth = R * 0.08;
      c.beginPath();
      c.moveTo(s * ex - s * R * 0.2, ey - R * 0.02);
      c.lineTo(s * ex + s * R * 0.2, ey - R * 0.02);
      c.stroke();
      c.beginPath();
      c.moveTo(s * (ex + R * 0.22), ey - R * 0.4);
      c.lineTo(s * (ex - R * 0.18), ey - R * 0.22);
      c.stroke();
    }
  } else if (blink) {
    c.strokeStyle = ink;
    c.lineWidth = R * 0.08;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * ex - R * 0.17, ey);
      c.quadraticCurveTo(s * ex, ey + R * 0.12, s * ex + R * 0.17, ey);
      c.stroke();
    }
  } else { // big sparkly eyes
    const lx = look * R * 0.05;
    for (const s of [-1, 1]) {
      const cx = s * ex + lx;
      c.fillStyle = ink;
      ell(c, cx, ey, R * 0.2, R * 0.25);
      c.fillStyle = fur.eye;
      c.save();
      c.beginPath();
      c.ellipse(cx, ey, R * 0.2, R * 0.25, 0, 0, TAU);
      c.clip();
      ell(c, cx, ey + R * 0.2, R * 0.2, R * 0.14);
      c.restore();
      c.fillStyle = '#fff';
      ell(c, cx + R * 0.07, ey - R * 0.1, R * 0.085, R * 0.095);
      ell(c, cx - R * 0.07, ey + R * 0.1, R * 0.04, R * 0.04);
    }
    if (worry > 0.35) { // worried brows + sweat drop
      c.strokeStyle = ink;
      c.lineWidth = R * 0.06;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * (ex + R * 0.18), ey - R * 0.36);
        c.lineTo(s * (ex - R * 0.14), ey - R * 0.46);
        c.stroke();
      }
      c.fillStyle = '#8fd6ff';
      c.beginPath();
      c.moveTo(R * 0.95, -R * 0.45);
      c.quadraticCurveTo(R * 0.82, -R * 0.2, R * 0.95, -R * 0.12);
      c.quadraticCurveTo(R * 1.08, -R * 0.2, R * 0.95, -R * 0.45);
      c.fill();
    }
  }

  // nose + mouth
  c.fillStyle = '#ff8fae';
  c.beginPath();
  c.moveTo(-R * 0.09, R * 0.27);
  c.quadraticCurveTo(0, R * 0.22, R * 0.09, R * 0.27);
  c.quadraticCurveTo(0, R * 0.4, -R * 0.09, R * 0.27);
  c.fill();
  c.strokeStyle = '#7a4a63';
  c.lineWidth = R * 0.055;
  if (grumpy) {
    c.beginPath();
    c.moveTo(-R * 0.16, R * 0.53);
    c.quadraticCurveTo(0, R * 0.4, R * 0.16, R * 0.53);
    c.stroke();
  } else if (happy) {
    c.fillStyle = '#ff7f9e';
    c.beginPath();
    c.moveTo(-R * 0.13, R * 0.42);
    c.quadraticCurveTo(0, R * 0.62, R * 0.13, R * 0.42);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(-R * 0.2, R * 0.4);
    c.quadraticCurveTo(-R * 0.1, R * 0.5, 0, R * 0.38);
    c.quadraticCurveTo(R * 0.1, R * 0.5, R * 0.2, R * 0.4);
    c.stroke();
  } else {
    c.beginPath();
    c.moveTo(-R * 0.18, R * 0.4);
    c.quadraticCurveTo(-R * 0.09, R * 0.5, 0, R * 0.38);
    c.quadraticCurveTo(R * 0.09, R * 0.5, R * 0.18, R * 0.4);
    c.stroke();
  }

  // whiskers
  c.strokeStyle = 'rgba(122, 90, 110, 0.45)';
  c.lineWidth = R * 0.035;
  for (const s of [-1, 1]) {
    for (const [dy, ty] of [[0.32, 0.2], [0.42, 0.46]]) {
      c.beginPath();
      c.moveTo(s * R * 0.55, dy * R);
      c.lineTo(s * R * 1.35, ty * R);
      c.stroke();
    }
  }

  // grumpy puff mark
  if (grumpy) {
    c.fillStyle = '#000';
    c.font = `${Math.round(R * 0.5)}px serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('💢', -R * 0.85, -R * 0.85);
  }
  c.restore();
}

// Two round front paws resting on the counter top (drawn after the counter).
export function drawPaws(c, x, y, R, fur, knead = 0, t = 0) {
  for (const s of [-1, 1]) {
    const up = knead && !reduced ? Math.max(0, Math.sin(t * 9 + (s > 0 ? Math.PI : 0))) * R * 0.12 : 0;
    const px = x + s * R * 0.42;
    const py = y - up;
    c.beginPath();
    c.ellipse(px, py, R * 0.27, R * 0.2, 0, 0, TAU);
    c.strokeStyle = fur.line;
    c.lineWidth = R * 0.1;
    c.stroke();
    c.fillStyle = fur.base;
    c.fill();
    c.strokeStyle = 'rgba(122, 90, 110, 0.35)';
    c.lineWidth = R * 0.04;
    c.lineCap = 'round';
    for (const d of [-0.08, 0.08]) {
      c.beginPath();
      c.moveTo(px + d * R, py + R * 0.04);
      c.lineTo(px + d * R, py + R * 0.17);
      c.stroke();
    }
  }
}

// A soft white thought bubble with little trailing puffs toward the cat's head.
export function drawBubble(c, x, y, r, { pop = 1, tailX = 0, tailY = 0 } = {}) {
  c.save();
  c.translate(x, y);
  c.scale(pop, pop);
  c.shadowColor = 'rgba(200, 90, 140, 0.3)';
  c.shadowBlur = 8;
  c.shadowOffsetY = 3;
  c.fillStyle = '#ffffff';
  const puffs = [[-0.55, -0.15, 0.55], [0.55, -0.15, 0.55], [0, -0.42, 0.6], [-0.35, 0.3, 0.5], [0.35, 0.3, 0.5], [0, 0.05, 0.75]];
  c.beginPath();
  for (const [px, py, pr] of puffs) { c.moveTo(px * r + pr * r, py * r); c.arc(px * r, py * r, pr * r, 0, TAU); }
  c.fill();
  c.beginPath(); c.arc(tailX * 0.55, tailY * 0.55 + r * 0.55, r * 0.17, 0, TAU); c.fill();
  c.beginPath(); c.arc(tailX * 0.85, tailY * 0.85 + r * 0.78, r * 0.1, 0, TAU); c.fill();
  c.restore();
}

function heartPath(c, s) {
  c.beginPath();
  c.moveTo(0, s * 0.95);
  c.bezierCurveTo(-s * 1.5, -s * 0.05, -s * 0.6, -s * 1.15, 0, -s * 0.4);
  c.bezierCurveTo(s * 0.6, -s * 1.15, s * 1.5, -s * 0.05, 0, s * 0.95);
  c.closePath();
}

// The patience heart: fills from the bottom; turns coral and pulses when nearly empty.
export function drawPatienceHeart(c, x, y, s, fill, t = 0) {
  const low = fill < 0.3;
  const pulse = low && !reduced ? 1 + Math.sin(t * 14) * 0.08 : 1;
  c.save();
  c.translate(x, y);
  c.scale(pulse, pulse);
  heartPath(c, s);
  c.fillStyle = '#fff';
  c.fill();
  c.save();
  heartPath(c, s);
  c.clip();
  c.fillStyle = low ? '#ff6f86' : '#ff9ec2';
  const top = s * 0.95 - s * 2.1 * Math.max(0, Math.min(1, fill));
  c.fillRect(-s * 1.6, top, s * 3.2, s * 3);
  c.fillStyle = 'rgba(255,255,255,0.55)';
  ell(c, -s * 0.42, -s * 0.35, s * 0.22, s * 0.14, -0.6);
  c.restore();
  heartPath(c, s);
  c.lineWidth = Math.max(2, s * 0.2);
  c.strokeStyle = low ? '#ff5a78' : '#ff86b0';
  c.stroke();
  c.restore();
}

// A tiny heart for purring particles.
export function drawTinyHeart(c, x, y, s, colour = '#ff8fb8') {
  c.save();
  c.translate(x, y);
  heartPath(c, s);
  c.fillStyle = colour;
  c.fill();
  c.restore();
}
