// Tiny Arcade home page + the in-game 🎮 Games menu.
import { test, expect } from '@playwright/test';

const GAMES = ['emoji-hunt', 'night-sky', 'snack-snake', 'dragon', 'dragon-nest', 'vine-prince'];

test('home lists every game and each one opens', async ({ page }) => {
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
  for (const [from, to] of [['emoji-hunt', 'night-sky'], ['night-sky', 'snack-snake'], ['snack-snake', 'dragon'], ['dragon', 'dragon-nest'], ['dragon-nest', 'vine-prince'], ['vine-prince', 'emoji-hunt']]) {
    await page.goto(`/${from}/`);
    await page.locator('#games-btn').tap();
    await expect(page.locator('#games-sheet')).toHaveClass(/open/);
    await expect(page.locator('#games-sheet .sheet-item')).toHaveCount(GAMES.length);
    await page.locator(`#games-sheet .sheet-item[data-game="${to}"]`).tap();
    await expect(page).toHaveURL(new RegExp(`/${to}/`));
  }
});
