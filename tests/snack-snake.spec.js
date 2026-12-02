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

// Screen point of a garden cell, from the test hooks on #board (data-cell / data-ox / data-oy).
const cellPoint = async (page, cx, cy) => page.locator('#board').evaluate((b, [x, y]) => {
  const r = b.getBoundingClientRect();
  const c = Number(b.dataset.cell);
  return { x: r.left + Number(b.dataset.ox) + (x + 0.5) * c, y: r.top + Number(b.dataset.oy) + (y + 0.5) * c };
}, [cx, cy]);

test('touching above the snake makes it head up there', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1&step=250');
  await start(page);
  const p = await cellPoint(page, 5, 1);
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-target', '5,1');
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'up', { timeout: 2000 });
});

test('touching behind the snake makes it turn around safely, not into itself', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1&step=150');
  await start(page);
  const p = await cellPoint(page, 0, 0);
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-dir', /up|down/, { timeout: 2000 });
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'left', { timeout: 4000 });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
});

test('arrow keys still steer', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1');
  await start(page);
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'up');
});

test('a U-turn into itself is ignored, and bonking the wall ends the game', async ({ page }) => {
  await page.goto('/snack-snake/?seed=1&step=25');
  await start(page);
  await page.keyboard.press('ArrowLeft'); // straight back into its own body: ignored
  await expect(page.locator('body')).toHaveAttribute('data-state', 'game-over', { timeout: 3000 });
  await expect(page.locator('#board')).toHaveAttribute('data-dir', 'right');
  await expect(page.locator('#next')).toHaveText('Play again');
});
