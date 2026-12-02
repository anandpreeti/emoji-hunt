// Night Sky Seeker checks, against the contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const URL = '/night-sky/?seed=1';
const tapNight = (page, n) => page.locator(`[data-night="${n}"]`).tap({ force: true });
const findAll = async (page) => {
  const targets = await page.locator('#targets [data-target]').evaluateAll((els) => els.map((e) => e.dataset.target));
  for (const t of targets) await page.locator(`#board [data-thing="${t}"]`).first().dispatchEvent('pointerdown');
};

test('menu shows 10 nights; only night 1 is open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('[data-night]')).toHaveCount(10);
  await expect(page.locator('[data-night="1"]')).toBeEnabled();
  await expect(page.locator('[data-night="2"]')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('a night shows hidden things and 3 to find', async ({ page }) => {
  await page.goto(URL);
  await tapNight(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#targets [data-target]')).toHaveCount(3);
  expect(await page.locator('#board [data-thing]').count()).toBeGreaterThanOrEqual(8);
  await expect(page.locator('#night')).toHaveText('Night 1');
});

test('tapping a wrong thing does not count', async ({ page }) => {
  await page.goto(URL);
  await tapNight(page, 1);
  const targets = await page.locator('#targets [data-target]').evaluateAll((els) => els.map((e) => e.dataset.target));
  const all = await page.locator('#board [data-thing]').evaluateAll((els) => els.map((e) => e.dataset.thing));
  await page.locator('#board [data-thing]').nth(all.findIndex((e) => !targets.includes(e))).dispatchEvent('pointerdown');
  await expect(page.locator('#targets [data-found="true"]')).toHaveCount(0);
});

test('clearing night 1 unlocks night 2', async ({ page }) => {
  await page.goto(URL);
  await tapNight(page, 1);
  await findAll(page);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'night-complete');
  await page.locator('#home').tap({ force: true });
  await expect(page.locator('[data-night="2"]')).toBeEnabled();
});

test('sunrise (time up) fails the night', async ({ page }) => {
  await page.goto('/night-sky/?seed=1&time=1');
  await tapNight(page, 1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'night-failed');
  await expect(page.locator('#next')).toHaveText('Try again');
});
