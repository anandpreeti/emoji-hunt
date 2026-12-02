// Garden Friends checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });
const patches = async (page) => ((await page.locator('#board').getAttribute('data-patches')) || '').split(',');
const patch = async (page, i) => (await patches(page))[i];

// #board[data-grid] = "x,y,cell" in page coordinates; patch i is row i/3, column i%3.
async function tapPatch(page, i) {
  const [x, y, cell] = (await page.locator('#board').getAttribute('data-grid')).split(',').map(Number);
  await page.touchscreen.tap(x + (i % 3 + 0.5) * cell, y + (Math.floor(i / 3) + 0.6) * cell);
}

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/garden-friends/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="1"]')).toBeEnabled();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  await expect(page.locator('a.back')).toHaveAttribute('href', '/');
  await tapLevel(page, 1);
  await page.waitForTimeout(400);
  expect(errors).toEqual([]);
});

test('level 1 starts with 9 empty patches and a goal of 5 flowers', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#level')).toHaveText('Level 1');
  await expect(page.locator('#goal')).toHaveText('5');
  await expect(page.locator('#bouquet')).toHaveText('0');
  expect(await patches(page)).toEqual(Array(9).fill('empty'));
});

test('tapping an empty patch plants a seed', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&grow=0.05');
  await tapLevel(page, 1);
  await tapPatch(page, 4);
  await expect.poll(() => patch(page, 4)).toBe('seed');
  expect(await patch(page, 0)).toBe('empty');
});

test('a plant grows into a flower that can be picked into the bouquet', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&grow=8');
  await tapLevel(page, 1);
  await tapPatch(page, 0);
  await expect.poll(() => patch(page, 0), { timeout: 5000 }).toBe('bloom');
  await expect(page.locator('#board')).toHaveAttribute('data-friends', '1'); // a butterfly or bee visits
  await tapPatch(page, 0);
  await expect(page.locator('#bouquet')).toHaveText('1');
  await expect.poll(() => patch(page, 0)).toBe('empty');
});

test('watering a thirsty plant quenches it', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&thirst=0.3&grow=0.05');
  await tapLevel(page, 1);
  await tapPatch(page, 2);
  await expect.poll(() => patch(page, 2), { timeout: 5000 }).toBe('thirsty');
  await tapPatch(page, 2);
  await expect(page.locator('#board')).toHaveAttribute('data-watered', '1');
  await expect.poll(() => patch(page, 2)).not.toBe('thirsty');
});

test('a bug on a plant can be shooed away', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&pest=0.3&grow=0.05');
  await tapLevel(page, 1);
  await tapPatch(page, 6);
  await expect.poll(() => patch(page, 6), { timeout: 5000 }).toBe('pest');
  await tapPatch(page, 6);
  await expect(page.locator('#board')).toHaveAttribute('data-shooed', '1');
  await expect.poll(() => patch(page, 6)).not.toBe('pest');
});

test('picking the goal finishes the level and unlocks the next one', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&grow=8&goal=2');
  await tapLevel(page, 1);
  await tapPatch(page, 0);
  await tapPatch(page, 8);
  await expect.poll(async () => { const p = await patches(page); return p[0] === 'bloom' && p[8] === 'bloom'; }, { timeout: 5000 }).toBe(true);
  await tapPatch(page, 0);
  await tapPatch(page, 8);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete');
  await expect(page.locator('#stars span.on')).toHaveCount(3);
  await page.locator('#home').tap();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level="2"]')).toBeEnabled();
});

test('sunset before the bouquet is ready fails the level', async ({ page }) => {
  await page.goto('/garden-friends/?seed=1&calm=1&time=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed', { timeout: 5000 });
  await expect(page.locator('#next')).toHaveText('Try again');
});
