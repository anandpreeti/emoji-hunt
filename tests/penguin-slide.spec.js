// Penguin Slide checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });
const board = (page) => page.locator('#board');

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/penguin-slide/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="1"]')).toBeEnabled();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  await expect(page.locator('#games-btn')).toBeVisible();
  expect(errors).toEqual([]);
});

test('level 1 starts sliding with 3 hearts and no fish', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#level')).toHaveText('Level 1');
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('#fish')).toHaveText('0');
  await expect.poll(async () => Number(await board(page).getAttribute('data-dist'))).toBeGreaterThan(50);
});

test('the welcome fish row is collected without hopping', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1&speed=2');
  await tapLevel(page, 1);
  await expect(page.locator('#fish')).toHaveText('3', { timeout: 5000 });
  await expect(page.locator('#fish')).toHaveAttribute('data-fish', '3');
});

test('tap = hop, a second tap in the air = double hop', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await page.touchscreen.tap(200, 300);
  await expect(board(page)).toHaveAttribute('data-air', '1');
  await expect(board(page)).toHaveAttribute('data-hops', '1');
  await page.touchscreen.tap(200, 300);
  await expect(board(page)).toHaveAttribute('data-hops', '2');
  await expect(board(page)).toHaveAttribute('data-air', '0', { timeout: 3000 }); // lands again
});

test('not hopping: the first snowball bumps the penguin (−1 heart)', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1&speed=2');
  await tapLevel(page, 1);
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '2', { timeout: 5000 });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
});

test('a hop clears the first snowball (no heart lost)', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1&speed=1.5');
  await tapLevel(page, 1);
  // hop when the first snowball is close (data-next = gap in px to the next obstacle)
  await page.waitForFunction(() => {
    const n = Number(document.querySelector('#board').dataset.next);
    return n >= 0 && n < 100;
  });
  await page.touchscreen.tap(200, 300);
  await expect.poll(async () => Number(await board(page).getAttribute('data-dist')), { timeout: 5000 }).toBeGreaterThan(640);
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '3');
});

test('reaching the igloo finishes the level and unlocks the next', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1&length=400&speed=2');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete', { timeout: 6000 });
  await expect(page.locator('#ov-title')).toHaveText('Home sweet home!', { timeout: 4000 });
  await expect(page.locator('#stars .on')).toHaveCount(3);
  await page.locator('#home').tap();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level="2"]')).toBeEnabled();
  await expect(page.locator('[data-level="3"]')).toBeDisabled();
});

test('three bumps = level failed, and it can be retried', async ({ page }) => {
  await page.goto('/penguin-slide/?seed=1&speed=3');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed', { timeout: 15000 });
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '0');
  await expect(page.locator('#next')).toHaveText('Try again', { timeout: 4000 });
  await page.locator('#next').tap({ force: true }); // the button breathes, so it is never "stable"
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
});
