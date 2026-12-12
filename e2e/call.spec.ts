import { expect, test } from '@playwright/test';

// Полный цикл режима «Позвони по номеру» в настоящих браузерах (со звуком и без него — без звука
// реплики «длятся» фиксированное время, сценарий всё равно доходит до конца).
test('набрать номер Котика → гудки → разговор → помахать → снова главный экран', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Первые варианты реплик: у Котика первая просьба — помахать.
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.getByRole('button', { name: 'Включить телефон' }).tap();

  // Номер Котика начинается с 15; на первой ступени набирают две цифры.
  await page.getByRole('button', { name: 'Котик' }).tap();
  for (const digit of ['1', '5']) {
    const key = page.getByRole('button', { name: digit, exact: true });
    await expect(key).toHaveAttribute('data-state', 'hint');
    await key.tap();
  }

  await expect(page.getByRole('button', { name: 'Положить трубку, Котик' })).toBeVisible();
  const wave = page.getByRole('button', { name: 'Помахать' });
  await expect(wave).toBeVisible({ timeout: 20_000 });
  await wave.tap();

  await expect(page.getByRole('button', { name: 'Котик' })).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => localStorage.getItem('allo.progress.v1'))).toContain(
    '"dialing":{"step":0,"streak":1}',
  );
  expect(errors).toEqual([]);
});

test('главный экран с контактами и клавиатурой помещается без прокрутки', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  const zero = page.getByRole('button', { name: '0', exact: true });
  await expect(zero).toBeVisible();
  const box = (await zero.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  for (const b of await page.getByRole('button').all()) {
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(72);
  }
});
