// Cake Stack checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });
const board = (page) => page.locator('#board');
const width = async (page) => Number(await board(page).getAttribute('data-width'));

// Tap the kitchen once the next layer is sliding (taps between layers are ignored).
async function dropLayer(page) {
  await expect(board(page)).toHaveAttribute('data-ready', '1');
  const box = await board(page).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.6);
}

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/cake-stack/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="1"]')).toBeEnabled();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  await expect(page.locator('#games-btn')).toBeVisible();
  expect(errors).toEqual([]);
});

test('level 1 starts with an empty cake and a goal of 8 layers', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/cake-stack/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#layers')).toHaveText('0');
  await expect(page.locator('#goal')).toHaveText('8');
  await expect(board(page)).toHaveAttribute('data-ready', '1');
  await expect(board(page)).toHaveAttribute('data-perfects', '0');
  expect(await width(page)).toBeGreaterThan(150);
  expect(errors).toEqual([]);
});

test('the layer slides back and forth', async ({ page }) => {
  await page.goto('/cake-stack/?seed=1');
  await tapLevel(page, 1);
  await expect(board(page)).toHaveAttribute('data-ready', '1');
  const a = Number(await board(page).getAttribute('data-offset'));
  await expect.poll(async () => Number(await board(page).getAttribute('data-offset'))).not.toBe(a);
});

test('a drop that hangs over the edge is trimmed', async ({ page }) => {
  await page.goto('/cake-stack/?seed=1&drop=20');
  await tapLevel(page, 1);
  await expect(board(page)).toHaveAttribute('data-ready', '1');
  const before = await width(page);
  await dropLayer(page);
  await expect(page.locator('#layers')).toHaveText('1');
  const after = await width(page);
  expect(Math.abs(after - (before - 20))).toBeLessThanOrEqual(1);
  await expect(board(page)).toHaveAttribute('data-perfects', '0');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
});

test('a perfect drop keeps the width; 3 in a row grow it back a little', async ({ page }) => {
  await page.goto('/cake-stack/?seed=1&drop=30,3,0,-2');
  await tapLevel(page, 1);
  await expect(board(page)).toHaveAttribute('data-ready', '1');
  const base = await width(page);
  await dropLayer(page); // 30px off: trimmed
  await expect(page.locator('#layers')).toHaveText('1');
  const trimmed = await width(page);
  expect(Math.abs(trimmed - (base - 30))).toBeLessThanOrEqual(1);
  await dropLayer(page); // 3px off = perfect
  await expect(page.locator('#layers')).toHaveText('2');
  await expect(board(page)).toHaveAttribute('data-perfects', '1');
  expect(await width(page)).toBe(trimmed);
  await dropLayer(page); // perfect #2
  await expect(board(page)).toHaveAttribute('data-perfects', '2');
  expect(await width(page)).toBe(trimmed);
  await dropLayer(page); // perfect #3 in a row: grows back 12px
  await expect(board(page)).toHaveAttribute('data-perfects', '3');
  expect(Math.abs((await width(page)) - (trimmed + 12))).toBeLessThanOrEqual(1);
});

test('reaching the goal wins the level and unlocks the next', async ({ page }) => {
  await page.goto('/cake-stack/?seed=1&goal=3&drop=perfect');
  await tapLevel(page, 1);
  for (let i = 1; i <= 3; i++) {
    await dropLayer(page);
    await expect(page.locator('#layers')).toHaveText(String(i));
  }
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete');
  await expect(page.locator('#ov-title')).toHaveText('Happy birthday!');
  await expect(page.locator('#stars .on')).toHaveCount(3);
  await page.goto('/cake-stack/?seed=1');
  await expect(page.locator('[data-level="2"]')).toBeEnabled();
  await expect(page.locator('[data-level="3"]')).toBeDisabled();
});

test('missing the cake fails the level', async ({ page }) => {
  await page.goto('/cake-stack/?seed=1&drop=0,miss');
  await tapLevel(page, 1);
  await dropLayer(page);
  await expect(page.locator('#layers')).toHaveText('1');
  await dropLayer(page);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed');
  await expect(page.locator('#layers')).toHaveText('1');
  await page.locator('#next').tap({ force: true }); // the button breathes, so it is never "stable"
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#layers')).toHaveText('0');
});
