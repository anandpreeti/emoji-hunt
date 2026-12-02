// The list of games in Tiny Arcade. The home page cards and the in-game 🎮 Games menu are
// both built from this list, so adding a game here puts it everywhere.
import { makeStore } from '/shared/kit.js';

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const GAMES = [
  {
    slug: 'emoji-hunt',
    name: 'Emoji Hunt',
    emoji: '🔍',
    tagline: 'Find 3 hidden emojis before time runs out',
    tile: 'linear-gradient(135deg, #ff7fb2, #ffb27f)',
    progress() {
      const s = makeStore('eh.');
      const best = s.read('bestRun', 0);
      const daily = s.read('daily', null);
      const parts = [];
      if (best) parts.push(`Best: level ${best}`);
      parts.push(daily && daily.key === todayKey() ? `Daily ✓ ${daily.time.toFixed(1)}s` : '📅 Daily is waiting');
      return parts.join(' · ');
    },
  },
  {
    slug: 'night-sky',
    name: 'Night Sky Seeker',
    emoji: '🌙',
    tagline: 'Catch things glowing in the twilight',
    tile: 'linear-gradient(180deg, #8f7be0, #e9a6d0 70%, #ffc9ad)',
    progress() {
      const stars = Object.values(makeStore('ns.').read('stars', {})).reduce((a, b) => a + b, 0);
      return stars ? `★ ${stars} / 30` : '10 nights to clear';
    },
  },
  {
    slug: 'snack-snake',
    name: 'Snack Snake',
    emoji: '🐍',
    tagline: "Touch where to go, eat snacks, don't bonk!",
    tile: 'linear-gradient(135deg, #7cf0b0, #5fd3ff)',
    progress() {
      const best = makeStore('ss.').read('best', 0);
      return best ? `Best: ${best} points` : 'How long can it grow?';
    },
  },
  {
    slug: 'dragon',
    name: 'Save the Dragon',
    emoji: '🐲',
    tagline: 'Tap the tiny villains to breathe fire at them',
    tile: 'linear-gradient(135deg, #c9b6ff, #ff9ccb)',
    progress() {
      const best = makeStore('dg.').read('best', 0);
      return best ? `Best: ${best} points` : 'The dragon needs you!';
    },
  },
  {
    slug: 'dragon-nest',
    name: 'Dragon Nest',
    emoji: '🥚',
    tagline: 'Eat villains, lay eggs, hatch a baby dragon army',
    tile: 'linear-gradient(135deg, #ffd59e, #ff9ccb)',
    progress() {
      const stars = Object.values(makeStore('dn.').read('stars', {})).reduce((a, b) => a + b, 0);
      return stars ? `★ ${stars} / 15` : '5 levels to hatch';
    },
  },
  {
    slug: 'vine-prince',
    name: 'Vine Prince',
    emoji: '🤴',
    tagline: 'Climb the vines, dodge critters, find the princess',
    tile: 'linear-gradient(180deg, #a8dcff, #c8f5d8 60%, #ffd1e6)',
    progress() {
      const found = makeStore('vp.').read('found', {});
      const items = ['🩰', '📿', '💍', '👸'].filter((_, i) => found[i + 1]);
      return items.length ? `Found ${items.join(' ')}` : '4 chapters to climb';
    },
  },
];

// Adds a "🎮 Games" button to a game's start screen (#menu) that opens a sheet listing
// every game. `current` is this game's slug.
export function mountGameMenu(current) {
  const menu = document.querySelector('#menu');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'games-btn';
  btn.className = 'games-btn';
  btn.textContent = '🎮 Games';
  menu.append(btn);

  const sheet = document.createElement('div');
  sheet.id = 'games-sheet';
  sheet.className = 'sheet';
  sheet.innerHTML = '<div class="sheet-backdrop"></div><div class="sheet-panel glass"><div class="sheet-grab"></div><h3>Tiny Arcade</h3><nav class="sheet-list"></nav><a class="sheet-home" href="/">All games on the home page →</a></div>';
  const list = sheet.querySelector('.sheet-list');
  for (const g of GAMES) {
    const a = document.createElement('a');
    a.className = 'sheet-item';
    a.href = `/${g.slug}/`;
    a.dataset.game = g.slug;
    if (g.slug === current) a.setAttribute('aria-current', 'page');
    const tile = document.createElement('span');
    tile.className = 'sheet-tile';
    tile.style.background = g.tile;
    tile.textContent = g.emoji;
    const text = document.createElement('span');
    text.className = 'sheet-text';
    const name = document.createElement('b');
    name.textContent = g.name;
    const sub = document.createElement('small');
    sub.textContent = g.slug === current ? "You're playing this" : g.progress();
    text.append(name, sub);
    a.append(tile, text);
    list.append(a);
  }
  document.body.append(sheet);

  const open = () => sheet.classList.add('open');
  const close = () => sheet.classList.remove('open');
  btn.addEventListener('click', open);
  sheet.querySelector('.sheet-backdrop').addEventListener('click', close);
  list.addEventListener('click', (e) => {
    const item = e.target.closest('.sheet-item');
    if (item && item.dataset.game === current) { e.preventDefault(); close(); }
  });
}
