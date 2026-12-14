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

test('на небольшом экране трубка под нулём и не сдвигается при наборе', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Включить телефон').tap();
  const call = button('Позвонить');
  await expect(call).toBeDisabled();
  const zero = (await button('0').boundingBox())!;
  const before = (await call.boundingBox())!;
  expect(before.y).toBeGreaterThanOrEqual(zero.y + zero.height);
  expect(before.y + before.height).toBeLessThanOrEqual(667);
  expect(before.x + before.width / 2).toBeCloseTo(zero.x + zero.width / 2, 0);
  for (const digit of '1234567') await button(digit).tap();
  await expect(call).toBeEnabled();
  expect(await call.boundingBox()).toEqual(before);
  const erase = (await button('Стереть цифру').boundingBox())!;
  expect(erase.x).toBeGreaterThan(before.x + before.width);
  expect(erase.y).toBeCloseTo(before.y, 0);
});

test('незнакомый номер → голосовой ответ → исправить цифру и дозвониться', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Включить телефон').tap();
  const erase = button('Стереть цифру');
  await expect(erase).toBeHidden();
  await button('1').tap();
  await button('9').tap();
  await button('Позвонить').tap();
  await expect(page.getByRole('img', { name: 'Абонент не найден' })).toBeVisible({ timeout: 10000 });
  const number = page.getByTestId('dial-area');
  await expect(number).toHaveText('19', { timeout: 8000 });
  await erase.tap();
  await expect(number).toHaveText('1');
  await button('5').tap();
  await button('Позвонить').tap();
  await expect(button('Положить трубку, Котик')).toBeVisible();
});
