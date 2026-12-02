// Kitty Café checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapLevel = (page, n) => page.locator(`[data-level="${n}"]`).tap({ force: true });
const tapTreat = (page, t) => page.locator(`#treats [data-treat="${t}"]`).tap();
// the first cat always sits in the middle seat and wants 🍩
const firstCatSeated = (page) => expect(page.locator('#board')).toHaveAttribute('data-wants', ',🍩,', { timeout: 5000 });

test('menu shows 5 levels; only level 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/kitty-cafe/?seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level]')).toHaveCount(5);
  await expect(page.locator('[data-level="1"]')).toBeEnabled();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('level 1 starts with 3 café hearts, a goal of 8 cats and 3 treats', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#cafe')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('#goal')).toHaveText('8');
  await expect(page.locator('#served')).toHaveText('0');
  await expect(page.locator('#treats [data-treat]')).toHaveCount(3);
  await firstCatSeated(page);
});

test('serving the treat a cat wants counts as served', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1');
  await tapLevel(page, 1);
  await firstCatSeated(page);
  await tapTreat(page, '🍩');
  await expect(page.locator('#served')).toHaveText('1');
  await expect(page.locator('#board')).toHaveAttribute('data-wants', /^[^🍩]*$/u);
});

test('a treat nobody ordered is not served and the cat keeps waiting', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1&goal=1');
  await tapLevel(page, 1);
  await firstCatSeated(page);
  await tapTreat(page, '🥛');
  await expect(page.locator('#board')).toHaveAttribute('data-oops', '1');
  await expect(page.locator('#served')).toHaveText('0');
  await expect(page.locator('#board')).toHaveAttribute('data-wants', ',🍩,');
  await expect(page.locator('#cafe')).toHaveAttribute('data-hearts', '3');
});

test('a cat that runs out of patience leaves grumpy and costs a heart', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1&patience=1');
  await tapLevel(page, 1);
  await firstCatSeated(page);
  await expect(page.locator('#cafe')).toHaveAttribute('data-hearts', '2', { timeout: 5000 });
  await expect(page.locator('#served')).toHaveText('0');
});

test('serving every cat clears the level and unlocks the next one', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1&goal=1');
  await tapLevel(page, 1);
  await firstCatSeated(page);
  await tapTreat(page, '🍩');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete', { timeout: 5000 });
  await expect(page.locator('#stars .on')).toHaveCount(3);
  await page.locator('#home').click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-level="2"]')).toBeEnabled();
  await tapLevel(page, 2);
  await expect(page.locator('#level')).toHaveText('Level 2');
  await expect(page.locator('#treats [data-treat]')).toHaveCount(4);
});

test('three grumpy cats and the level is failed', async ({ page }) => {
  await page.goto('/kitty-cafe/?seed=1&patience=0.5&speed=4');
  await tapLevel(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed', { timeout: 10000 });
  await expect(page.locator('#cafe')).toHaveAttribute('data-hearts', '0');
  await page.locator('#home').click();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
});
