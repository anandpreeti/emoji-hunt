// Vine Prince checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const tapChapter = (page, n) => page.locator(`[data-chapter="${n}"]`).tap({ force: true });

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

const vinePoint = async (page, lane) => page.locator('#board').evaluate((b, l) => {
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width * [0.2, 0.5, 0.8][l], y: r.top + r.height * 0.4 };
}, lane);

test('tapping a vine makes the prince jump straight onto that vine', async ({ page }) => {
  await page.goto('/vine-prince/?seed=1');
  await tapChapter(page, 1);
  await expect(page.locator('#hearts')).toHaveAttribute('data-hearts', '3');
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '1');
  let p = await vinePoint(page, 2);
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '2');
  p = await vinePoint(page, 0); // two vines over in one jump
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '0');
  p = await vinePoint(page, 0); // tapping his own vine does nothing
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('#board')).toHaveAttribute('data-lane', '0');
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

test('meeting the princess plays the surprise scene, then the finale card', async ({ page }) => {
  await page.goto('/vine-prince/?seed=1');
  await page.evaluate(() => localStorage.setItem('vp.cleared', '3'));
  await page.goto('/vine-prince/?seed=1&length=300&speed=3');
  await tapChapter(page, 4);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'meeting', { timeout: 5000 });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'chapter-complete', { timeout: 6000 });
  await expect(page.locator('#ov-title')).toHaveText('You found the princess!');
});
