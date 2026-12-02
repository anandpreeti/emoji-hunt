// Dragon Nest checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/dragon-nest/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('level 1 starts with a full nest and a goal of 2 babies', async ({ page }) => {
  await page.goto('/dragon-nest/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#nest')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('#goal')).toHaveText('2');
  await expect(page.locator('#babies')).toHaveText('0');
});

test('eating a villain lays an egg that hatches into a baby dragon', async ({ page }) => {
  await page.goto('/dragon-nest/?seed=1&eat=1&hatch=0.4');
  await tapLevel(page, 1);
  // lead the dragon to the right, on the path of the first villain (it always comes from the right)
  const spot = await page.locator('#board').evaluate((b) => {
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width - 70, y: r.top + r.height * 0.58 };
  });
  await page.touchscreen.tap(spot.x, spot.y);
  await expect(page.locator('#babies')).toHaveText('1', { timeout: 8000 });
});

test('villains reaching the nest raid it after 3 hits', async ({ page }) => {
  await page.goto('/dragon-nest/?seed=1&speed=6');
  await tapLevel(page, 1);
  // move the dragon out of the way, to the top-left corner
  const box = await page.locator('#board').boundingBox();
  await page.touchscreen.tap(box.x + 20, box.y + 20);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed', { timeout: 10000 });
  await expect(page.locator('#nest')).toHaveAttribute('data-hearts', '0');
});

test('villains can hurt the baby dragons: two bumps and a baby is lost', async ({ page }) => {
  await page.goto('/dragon-nest/?seed=1&eat=1&hatch=0.3&hunt=1&speed=2.5&goal=9');
  await tapLevel(page, 1);
  const spot = await page.locator('#board').evaluate((b) => {
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width - 70, y: r.top + r.height * 0.58 };
  });
  await page.touchscreen.tap(spot.x, spot.y);
  await expect(page.locator('#babies')).toHaveText('1', { timeout: 8000 });
  const box = await page.locator('#board').boundingBox();
  await page.touchscreen.tap(box.x + 20, box.y + 20); // mom leaves the babies alone
  await expect(page.locator('#board')).not.toHaveAttribute('data-lost', '0', { timeout: 20000 });
});
