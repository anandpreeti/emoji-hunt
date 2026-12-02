// Smoke checks against the test contract in CLAUDE.md.
import { test, expect } from '@playwright/test';

const URL = '/emoji-hunt/?seed=1';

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

const tapStart = (page, id = '#start') => page.locator(id).tap({ force: true });
const findAll = async (page) => {
  const targets = await page.locator('#targets [data-target]')
    .evaluateAll((els) => els.map((e) => e.dataset.target));
  for (const t of targets) await page.locator(`#board [data-emoji="${t}"]`).first().dispatchEvent('pointerdown');
};

test('a run starts with 3 lives', async ({ page }) => {
  await page.goto(URL);
  await tapStart(page);
  await expect(page.locator('#lives')).toHaveAttribute('data-lives', '3');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'run');
});

test('time running out costs a life, and 3 time-outs end the run', async ({ page }) => {
  await page.goto('/emoji-hunt/?seed=1&time=1');
  await tapStart(page);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed');
  await expect(page.locator('#lives')).toHaveAttribute('data-lives', '2');
  await page.locator('#next').tap({ force: true });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'level-failed');
  await expect(page.locator('#lives')).toHaveAttribute('data-lives', '1');
  await page.locator('#next').tap({ force: true });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'run-over');
  await expect(page.locator('#lives')).toHaveAttribute('data-lives', '0');
});

test('daily challenge: 5 rounds, then a result to share, one try per day', async ({ page }) => {
  await page.goto(URL);
  await tapStart(page, '#daily');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'daily');
  for (let round = 1; round <= 5; round++) {
    await expect(page.locator('#level')).toHaveText(`Daily ${round}/5`);
    await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
    await findAll(page);
  }
  await expect(page.locator('body')).toHaveAttribute('data-state', 'daily-done');
  await expect(page.locator('#next')).toHaveText('Share');
  await page.locator('#home').tap({ force: true });
  await expect(page.locator('#daily')).toHaveText(/Daily done/);
  await tapStart(page, '#daily'); // second try the same day shows the result, no new game
  await expect(page.locator('body')).toHaveAttribute('data-state', 'daily-done');
});
