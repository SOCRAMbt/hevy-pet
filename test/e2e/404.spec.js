import { expect, test } from '@playwright/test';

test('a nested wrong address keeps the 404 status, loads everything and fits', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // measure the settled layout
  const response = await page.goto('/some/deep/place');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('He is claiming it anyway.');
  await expect(page.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/');
  await expect(page.getByTestId('nf-path')).toHaveText('/some/deep/place');
  await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  const offset = await page.evaluate(() => {
    const middle = (s) => {
      const box = document.querySelector(s).getBoundingClientRect();
      return box.x + box.width / 2;
    };
    return Math.abs(middle('.nf-plate') - middle('.nf-stage'));
  });
  expect(offset).toBeLessThan(2);
  expect(errors).toEqual([]);
});

test('poking him takes the address, and it can be taken back', async ({ page }) => {
  await page.goto('/lost/thing?x=1');
  await page.getByTestId('nf-gorilla').click();
  await expect(page).toHaveURL(/\/mine\/lost\/thing\?x=1$/);
  await expect(page.getByTestId('nf-path')).toHaveText('/mine/lost/thing');
  await expect(page.getByTestId('nf-old')).toHaveText('/lost/thing');
  await expect(page.getByTestId('nf-comment')).toContainText('put my name on your address');
  await page.getByTestId('nf-gorilla').press('Enter');
  await expect(page.getByTestId('nf-count')).toHaveText('2');
  await expect(page).toHaveURL(/\/mine\/lost\/thing\?x=1$/);

  const response = await page.reload();
  expect(response.status()).toBe(404);
  await page.getByTestId('nf-gorilla').click();
  await expect(page.getByTestId('nf-path')).toHaveText('/mine/lost/thing');

  await page.getByTestId('nf-reclaim').click();
  await expect(page).toHaveURL(/\/\/[^/]+\/lost\/thing\?x=1$/);
  await expect(page.getByTestId('nf-reclaim')).toBeHidden();
});

test('speaks Spanish when that was the stored choice, and can switch', async ({ page }) => {
  await page.goto('/nada');
  await page.getByTestId('nf-lang').click();
  await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Él la reclama igual.');
});

test('the address is shown as text, and hostile paths stay on this site', async ({ page }) => {
  await page.goto('/%3Cimg%20src=x%3E');
  await expect(page.getByTestId('nf-path')).toHaveText('/<img src=x>');
  await page.goto('http://localhost:3179//example.invalid/x');
  await page.getByTestId('nf-gorilla').click();
  await page.getByTestId('nf-reclaim').click();
  expect(new URL(page.url()).hostname).toBe('localhost');
});

test('falls back when the lost art is missing', async ({ page }) => {
  await page.route('**/mascot/lost.webp', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/nope');
  await expect(page.locator('#nf-art')).toHaveAttribute('src', '/mascot/confused.webp');
});
