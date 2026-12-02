// Renders the app icons into site/icons/ (on macOS Chromium uses Apple's emoji font).
// Run: npm run icons
import { chromium } from '@playwright/test';

const SIZES = { 'icon-512.png': 512, 'icon-192.png': 192, 'apple-touch-icon.png': 180 };

const html = (s) => `<!doctype html><html><body style="margin:0">
<div style="width:${s}px;height:${s}px;display:grid;place-items:center;position:relative;overflow:hidden;
  background:radial-gradient(circle at 25% 20%,#ffd1e6,transparent 55%),radial-gradient(circle at 80% 85%,#c9dcff,transparent 55%),linear-gradient(135deg,#ff7fb2,#ffb27f);">
  <div style="position:absolute;font-size:${s * 0.2}px;left:12%;top:10%;opacity:.85;transform:rotate(-15deg)">🍩</div>
  <div style="position:absolute;font-size:${s * 0.16}px;right:12%;top:16%;opacity:.85;transform:rotate(12deg)">🐙</div>
  <div style="position:absolute;font-size:${s * 0.17}px;left:16%;bottom:12%;opacity:.85;transform:rotate(10deg)">🦊</div>
  <div style="font-size:${s * 0.5}px;line-height:1;filter:drop-shadow(0 ${s * 0.03}px ${s * 0.04}px rgba(80,20,60,.35));transform:rotate(-10deg)">🔍</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, s] of Object.entries(SIZES)) {
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(html(s));
  await page.screenshot({ path: `site/icons/${name}`, clip: { x: 0, y: 0, width: s, height: s } });
}
await browser.close();
console.log('icons written to site/icons/');
