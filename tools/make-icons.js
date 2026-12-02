// Renders the Tiny Arcade icons into site/icons/ (on macOS Chromium uses Apple's emoji font).
// Run: npm run icons
import { chromium } from '@playwright/test';

const SIZES = { 'icon-512.png': 512, 'icon-192.png': 192, 'apple-touch-icon.png': 180 };

const html = (s) => `<!doctype html><html><body style="margin:0">
<div style="width:${s}px;height:${s}px;position:relative;overflow:hidden;
  background:radial-gradient(circle at 25% 20%,#ffd1e6,transparent 55%),linear-gradient(135deg,#ff7fb2 0%,#ffb27f 48%,#b597ec 52%,#8f7be0 100%);">
  <div style="position:absolute;font-size:${s * 0.34}px;line-height:1;left:10%;top:12%;transform:rotate(-12deg);filter:drop-shadow(0 ${s * 0.02}px ${s * 0.03}px rgba(80,20,60,.35))">🔍</div>
  <div style="position:absolute;font-size:${s * 0.34}px;line-height:1;right:10%;bottom:12%;transform:rotate(10deg);filter:drop-shadow(0 0 ${s * 0.05}px rgba(255,240,180,.9))">🌙</div>
  <div style="position:absolute;font-size:${s * 0.2}px;line-height:1;right:14%;top:10%;transform:rotate(12deg)">🎈</div>
  <div style="position:absolute;font-size:${s * 0.12}px;line-height:1;left:16%;bottom:16%">✨</div>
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
