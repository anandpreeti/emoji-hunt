// Bubble Bath checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });

// Bubbles live on a canvas; the game exposes screen points as "x,y" in #board data attributes.
async function tapHook(page, attr) {
  const board = page.locator('#board');
  await expect(board).toHaveAttribute(attr, /^-?\d+,-?\d+$/);
  const at = await board.getAttribute(attr);
  const [x, y] = at.split(',').map(Number);
  await page.touchscreen.tap(x, y);
}

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/bubble-bath/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="1"]')).toBeEnabled();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test('level 1 starts warm with a goal of 3 ducks', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#goal')).toHaveText('3');
  await expect(page.locator('#ducks')).toHaveText('0');
  await expect(page.locator('#level')).toHaveText('Level 1');
  await expect(page.locator('#thermo')).toHaveAttribute('data-left', '45');
});

test('tapping a bubble pops it', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1&speed=0.1');
  await tapLevel(page, 1);
  await tapHook(page, 'data-bubble-at');
  await expect(page.locator('#board')).not.toHaveAttribute('data-popped', '0');
});

test('a chain of 4 same-coloured bubbles is Bubbly', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1&speed=0.1');
  await tapLevel(page, 1);
  // the starter clump: 4 touching bubbles of one colour
  await expect.poll(async () => Number(await page.locator('#board').getAttribute('data-chain-size'))).toBeGreaterThanOrEqual(4);
  await tapHook(page, 'data-chain-at');
  await expect(page.locator('#board')).toHaveAttribute('data-bubbly', '1');
  // the chain pops as a little wave, one ring of neighbours after another
  await expect.poll(async () => Number(await page.locator('#board').getAttribute('data-popped'))).toBeGreaterThanOrEqual(4);
});

test('popping a duck bubble frees the duck', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1&speed=0.1');
  await tapLevel(page, 1);
  await tapHook(page, 'data-duck-at');
  await expect(page.locator('#ducks')).toHaveText('1');
  await expect(page.locator('.duck-slot[data-filled="true"]')).toHaveCount(1);
});

test('freeing every duck wins the level and unlocks the next', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1&speed=0.1&goal=1');
  await tapLevel(page, 1);
  await tapHook(page, 'data-duck-at');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete');
  await expect(page.locator('#stars .on')).toHaveCount(3);
  await page.locator('#home').tap({ force: true });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level="2"]')).toBeEnabled();
});

test('the water cools: level failed', async ({ page }) => {
  await page.goto('/bubble-bath/?seed=1&time=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed', { timeout: 5000 });
  await expect(page.locator('#ducks')).toHaveText('0');
  await expect(page.locator('#next')).toHaveText('Warm it up');
});
