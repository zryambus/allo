import { expect, test } from '@playwright/test';

test('телефон включается касанием', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  await expect(page.getByTestId('phone-on')).toBeVisible();
});

test('PWA-манифест: standalone, портрет, иконки', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ display: 'standalone', orientation: 'portrait', lang: 'ru' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});

test('страница не масштабируется и не прокручивается', async ({ page }) => {
  await page.goto('/');
  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).toContain('user-scalable=no');
  const scroll = await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight);
  expect(scroll).toBeLessThanOrEqual(0);
});
