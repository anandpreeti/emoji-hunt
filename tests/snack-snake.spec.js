// Snack Snake checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const start = (page) => page.locator('#start').tap({ force: true });

test('menu loads without errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/snack-snake/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  expect(errors).toEqual([]);
});

test('the snake eats the first snack straight ahead', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1');
  await start(page);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#score')).toHaveText('1', { timeout: 3000 });
});

test('arrow keys and the arrow pads steer', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1');
  await start(page);
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'up');
  await page.locator('[data-pad="left"]').dispatchEvent('pointerdown');
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'left');
});

test('a U-turn into itself is ignored, and bonking the wall ends the game', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1&step=25');
  await start(page);
  await page.keyboard.press('ArrowLeft'); // straight back into its own body: ignored
  await expect(page.locator('body')).toHaveAttribute('data-state', 'game-over', { timeout: 3000 });
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'right');
  await expect(page.locator('#next')).toHaveText('Play again');
});
