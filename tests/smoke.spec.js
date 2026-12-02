// Smoke checks against the test contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const URL = '/?seed=1';

test('loads without errors and shows the menu', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'menu');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('starting a level shows a board and 3 targets', async ({ page }) => {
  await page.goto(URL);
  await page.locator('#start').tap({ force: true }); // Play pulses forever, so never 'stable'
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('#targets [data-target]')).toHaveCount(3);
  expect(await page.locator('#board [data-emoji]').count()).toBeGreaterThan(10);
  await expect(page.locator('#level')).toHaveText(/1/);
});

test('tapping a wrong emoji does not count as a find', async ({ page }) => {
  await page.goto(URL);
  await page.locator('#start').tap({ force: true }); // Play pulses forever, so never 'stable'
  const targets = await page.locator('#targets [data-target]')
    .evaluateAll((els) => els.map((e) => e.dataset.target));
  const all = await page.locator('#board [data-emoji]')
    .evaluateAll((els) => els.map((e) => e.dataset.emoji));
  const wrongIndex = all.findIndex((e) => !targets.includes(e));
  await page.locator('#board [data-emoji]').nth(wrongIndex).dispatchEvent('pointerdown');
  await expect(page.locator('#targets [data-found="true"]')).toHaveCount(0);
});

test('finding all 3 targets completes the level', async ({ page }) => {
  await page.goto(URL);
  await page.locator('#start').tap({ force: true }); // Play pulses forever, so never 'stable'
  const targets = await page.locator('#targets [data-target]')
    .evaluateAll((els) => els.map((e) => e.dataset.target));
  for (const t of targets) {
    await page.locator(`#board [data-emoji="${t}"]`).first().dispatchEvent('pointerdown');
    await expect(page.locator(`#targets [data-target="${t}"]`)).toHaveAttribute('data-found', 'true');
  }
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-complete');
});
