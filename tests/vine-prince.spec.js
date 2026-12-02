// Vine Prince checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapChapter = (page, n) => page.locator(`[data-chapter="${n}"]`).tap({ force: true });
const prince = async (page) => page.locator('#board').evaluate((b) => {
  const r = b.getBoundingClientRect();
  const lane = Number(b.dataset.lane);
  return { x: r.left + r.width * [0.2, 0.5, 0.8][lane], y: r.top + r.height * 0.72 };
});

test('menu shows 4 chapters with the items still to find', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/vine-prince/?seed=1');
  await expect(page.locator('[data-chapter]')).toHaveCount(4);
  await expect(page.locator('[data-chapter="1"]')).toHaveAttribute('data-found', 'false');
  await expect(page.locator('[data-chapter="2"]')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('tapping left or right of the prince hops vines', async ({ page }) => {
  await page.goto('/vine-prince/?seed=1');
  await tapChapter(page, 1);
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '1');
  const p = await prince(page);
  await page.touchscreen.tap(p.x + 80, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '2');
  await page.touchscreen.tap(p.x - 120, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '1');
});

test('staying on the middle vine bumps into the first critter', async ({ page }) => {
  await page.goto('/vine-prince/?seed=1&speed=3');
  await tapChapter(page, 1);
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '2', { timeout: 5000 });
});

test('reaching the top finds the slippers and opens chapter 2', async ({ page }) => {
  await page.goto('/vine-prince/?seed=1&length=300&speed=3');
  await tapChapter(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'chapter-complete', { timeout: 5000 });
  await expect(page.locator('#ov-title')).toHaveText('Found her slippers!');
  await page.locator('#home').tap({ force: true });
  await expect(page.locator('[data-chapter="1"]')).toHaveAttribute('data-found', 'true');
  await expect(page.locator('[data-chapter="2"]')).toBeEnabled();
});
