import { expect, test, type Page } from '@playwright/test';

// Режим «Буквенный телефон»: протянуть буквы по проводу, прочитать имя — звонок этому контакту.
async function drag(page: Page, from: string, to: string) {
  const a = (await page.locator(from).boundingBox())!;
  const b = (await page.locator(to).boundingBox())!;
  const y = a.y + a.height / 2;
  await page.mouse.move(a.x + a.width / 2, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + a.width / 2 + ((b.x - a.x) * i) / 10, y);
  await page.mouse.up();
}

test('прочитать ЛИ-СА по проводу → звонок Лисе → после трубки следующее слово', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  // Ступень «два разных слога», первое слово — ЛИСА.
  await page.evaluate(() =>
    localStorage.setItem(
      'allo.progress.v1',
      JSON.stringify({ dialing: { step: 0, streak: 0 }, reading: { step: 4, streak: 0 }, mode: 'letters' }),
    ),
  );
  await page.reload();
  await page.getByRole('button', { name: 'Включить телефон' }).tap();

  const word = page.getByTestId('blend-area');
  await expect(word.getByRole('group', { name: 'ЛИСА' })).toBeVisible();
  const syllable = (i: number) => `[data-testid="blend-area"] [data-syllable="${i}"]`;

  // Ждём хода ребёнка (после вступительной фразы) и тянем Л к И, затем С к А.
  await expect(page.locator(`${syllable(0)} [data-draggable]`)).toBeVisible({ timeout: 10_000 });
  await drag(page, `${syllable(0)} [data-letter="0"]`, `${syllable(0)} [data-letter="1"]`);
  await expect(page.locator(syllable(0))).toHaveAttribute('data-state', 'merged');
  await expect(page.locator(`${syllable(1)} [data-draggable]`)).toBeVisible({ timeout: 10_000 });
  await drag(page, `${syllable(1)} [data-letter="0"]`, `${syllable(1)} [data-letter="1"]`);

  const hangUp = page.getByRole('button', { name: 'Положить трубку, Лиса' });
  await expect(hangUp).toBeVisible({ timeout: 15_000 });
  await hangUp.tap();
  await expect(word.getByRole('group', { name: 'СОВА' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('переключатель режима: цифры ⇄ буквы, выбор запоминается', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  await page.getByRole('button', { name: 'Буквы' }).tap();
  await expect(page.getByRole('button', { name: 'М', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  await page.getByRole('button', { name: 'Цифры' }).tap();
  await expect(page.getByRole('button', { name: 'Котик' })).toBeVisible();
});

for (const step of [0, 4]) {
  test(`возврат к цифрам касанием в том же месте со ступени ${step}`, async ({ page }) => {
    await page.setViewportSize(step === 0 ? { width: 390, height: 844 } : { width: 320, height: 568 });
    await page.addInitScript((step) => {
      localStorage.setItem(
        'allo.progress.v1',
        JSON.stringify({
          dialing: { step: 0, streak: 0 },
          reading: { step, streak: 0 },
          mode: 'digits',
        }),
      );
    }, step);
    await page.goto('/');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Включить телефон').tap();
    const origin = (await button('Буквы').boundingBox())!;
    const tap = () => page.touchscreen.tap(origin.x + origin.width / 2, origin.y + origin.height / 2);
    await tap();
    await expect(button('Цифры')).toBeVisible();
    expect(await button('Цифры').boundingBox()).toEqual(origin);
    if (step === 0) {
      await expect(button('М')).toBeVisible();
    } else {
      await expect(page.getByTestId('blend-area').getByRole('group', { name: 'ЛИСА' })).toBeVisible();
      for (const tile of await page.getByTestId('blend-area').locator('[data-letter]').all()) {
        await expect(tile).toBeInViewport({ ratio: 1 });
      }
    }
    await tap();
    await expect(button('Буквы')).toBeVisible();
  });
}
