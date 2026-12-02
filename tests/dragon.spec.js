// Save the Dragon checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const start = (page) => page.locator('#start').tap({ force: true });

test('menu loads without errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/dragon/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  expect(errors).toEqual([]);
});

test('a new game starts with a healthy dragon', async ({ page }) => {
  await page.goto('/dragon/?seed=1');
  await start(page);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#health')).toHaveAttribute('data-health', '5');
  await expect(page.locator('#wave')).toHaveText('Wave 1');
});

test('breathing fire at the first villain (from the right) chases it away', async ({ page }) => {
  await page.goto('/dragon/?seed=1');
  await start(page);
  const box = await page.locator('#board').boundingBox();
  const target = { x: box.x + box.width - 12, y: box.y + box.height / 2 - 4 };
  await page.waitForTimeout(1200); // the first villain appears after 0.8s, straight from the right
  for (let i = 0; i < 6; i++) {
    await page.touchscreen.tap(target.x, target.y);
    if ((await page.locator('#score').textContent()) !== '0') break;
    await page.waitForTimeout(300);
  }
  await expect(page.locator('#score')).toHaveText('1', { timeout: 3000 });
  await expect(page.locator('#health')).toHaveAttribute('data-health', '5');
});

test('villains that get through hurt the dragon, and 5 hits make it faint', async ({ page }) => {
  await page.goto('/dragon/?seed=1&speed=6');
  await start(page);
  await expect(page.locator('#health')).not.toHaveAttribute('data-health', '5', { timeout: 5000 });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'game-over', { timeout: 10000 });
  await expect(page.locator('#health')).toHaveAttribute('data-health', '0');
  await expect(page.locator('#next')).toHaveText('Save it again');
});

test('the big 👹 villain needs 5 fireballs, and is worth 5 points', async ({ page }) => {
  await page.goto('/dragon/?seed=1&boss=1');
  await start(page);
  const box = await page.locator('#board').boundingBox();
  const target = { x: box.x + box.width - 12, y: box.y + box.height / 2 - 4 };
  await page.waitForTimeout(1200);
  await page.touchscreen.tap(target.x, target.y);
  await page.waitForTimeout(700);
  await expect(page.locator('#score')).toHaveText('0'); // one hit is not enough
  for (let i = 0; i < 10 && (await page.locator('#score').textContent()) === '0'; i++) {
    await page.touchscreen.tap(target.x, target.y);
    await page.waitForTimeout(260);
  }
  await expect(page.locator('#score')).toHaveText('5', { timeout: 3000 });
});
