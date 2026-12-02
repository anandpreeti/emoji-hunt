// Tiny Arcade home page checks.
import { test, expect } from '@playwright/test';

test('home lists every game and each one opens', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.locator('a[data-game]')).toHaveCount(2);
  for (const [game, state] of [['emoji-hunt', 'menu'], ['night-sky', 'menu']]) {
    await page.goto('/');
    await page.locator(`a[data-game="${game}"]`).tap();
    await expect(page).toHaveURL(new RegExp(`/${game}/`));
    await expect(page.locator('body')).toHaveAttribute('data-state', state);
    await page.locator('a.back').tap();
    await expect(page.locator('a[data-game]')).toHaveCount(2);
  }
  expect(errors).toEqual([]);
});
