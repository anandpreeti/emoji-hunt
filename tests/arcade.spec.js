// Tiny Arcade home page + the in-game 🎮 Games menu. GAMES = the order of site/shared/games.js.
import { test, expect } from '@playwright/test';

const GAMES = ['snack-snake', 'vine-prince', 'emoji-hunt', 'night-sky', 'dragon', 'dragon-nest',
  'cake-stack', 'kitty-cafe', 'penguin-slide', 'bubble-bath', 'garden-friends'];

test('home lists every game and each one opens', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.locator('a[data-game]')).toHaveCount(GAMES.length);
  for (const game of GAMES) {
    await page.goto('/');
    await page.locator(`a[data-game="${game}"]`).tap();
    await expect(page).toHaveURL(new RegExp(`/${game}/`));
    await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
    await page.locator('a.back').tap();
    await expect(page.locator('a[data-game]')).toHaveCount(GAMES.length);
  }
  expect(errors).toEqual([]);
});

test('every game has a 🎮 Games menu that switches games', async ({ page }) => {
  test.setTimeout(60_000);
  const pairs = GAMES.map((g, i) => [g, GAMES[(i + 1) % GAMES.length]]); // every game → the next
  for (const [from, to] of pairs) {
    await page.goto(`/${from}/`);
    await page.locator('#games-btn').tap();
    await expect(page.locator('#games-sheet')).toHaveClass(/open/);
    await expect(page.locator('#games-sheet .sheet-item')).toHaveCount(GAMES.length);
    await page.locator(`#games-sheet .sheet-item[data-game="${to}"]`).tap();
    await expect(page).toHaveURL(new RegExp(`/${to}/`));
  }
});
