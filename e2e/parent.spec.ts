import { expect, test, type Page } from '@playwright/test';

async function powerOn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
}

async function holdCorners(page: Page, duration = 3000) {
  const first = page.locator('[data-lock-corner="top-left"]');
  const second = page.locator('[data-lock-corner="bottom-right"]');
  await first.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 11, clientX: 8, clientY: 8 });
  await second.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 22, clientX: 8, clientY: 8 });
  await page.clock.fastForward(duration);
}

async function openAdultZone(page: Page) {
  await holdCorners(page);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toBeVisible();
}

test('зона открывается двумя одновременными касаниями в противоположных углах на три секунды', async ({
  page,
  browserName,
}) => {
  await page.clock.install();
  await powerOn(page);

  const topLeft = page.locator('[data-lock-corner="top-left"]');
  const bottomRight = page.locator('[data-lock-corner="bottom-right"]');
  if (browserName === 'chromium') {
    const top = await topLeft.boundingBox();
    const bottom = await bottomRight.boundingBox();
    if (!top || !bottom) throw new Error('Области родительского жеста не отображаются');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { id: 1, x: top.x + top.width / 2, y: top.y + top.height / 2 },
        { id: 2, x: bottom.x + bottom.width / 2, y: bottom.y + bottom.height / 2 },
      ],
    });
    await page.clock.fastForward(3000);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByRole('heading', { name: 'Для взрослых' })).toBeVisible();
    return;
  }

  await topLeft.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
  await page.clock.fastForward(3500);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toHaveCount(0);

  await bottomRight.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 2 });
  await page.clock.fastForward(2800);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toHaveCount(0);
  await page.clock.fastForward(200);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toBeVisible();
});

test('один палец или ранний отпуск не открывают взрослую зону', async ({ page }) => {
  await page.clock.install();
  await powerOn(page);

  const topLeft = page.locator('[data-lock-corner="top-left"]');
  const bottomRight = page.locator('[data-lock-corner="bottom-right"]');
  await topLeft.dispatchEvent('pointerdown', { pointerType: 'mouse', pointerId: 0 });
  await bottomRight.dispatchEvent('pointerdown', { pointerType: 'mouse', pointerId: 1 });
  await page.clock.fastForward(3500);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toHaveCount(0);

  await topLeft.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 1 });
  await page.clock.fastForward(3500);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toHaveCount(0);

  await bottomRight.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 2 });
  await page.clock.fastForward(1800);
  await topLeft.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 1 });
  await page.clock.fastForward(3000);
  await expect(page.getByRole('heading', { name: 'Для взрослых' })).toHaveCount(0);
});

test('настройки переживают перезагрузку', async ({ page }) => {
  await page.clock.install();
  await powerOn(page);
  await openAdultZone(page);

  await page.getByRole('checkbox', { name: 'Буквенный телефон' }).uncheck();
  await page.getByLabel('Длина номера').selectOption('2');
  await page.getByLabel('Лимит игры').selectOption('10');
  const volume = page.getByRole('slider', { name: 'Громкость' });
  await volume.focus();
  await volume.press('Home');
  for (let index = 0; index < 8; index += 1) await volume.press('ArrowRight');
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('allo.settings.v1') ?? '{}').dialingStep))
    .toBe(2);
  await page.getByRole('button', { name: 'Закрыть настройки' }).tap();
  await page.reload();
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  await openAdultZone(page);

  await expect(page.getByRole('checkbox', { name: 'Буквенный телефон' })).not.toBeChecked();
  await expect(page.getByLabel('Длина номера')).toHaveValue('2');
  await expect(page.getByLabel('Лимит игры')).toHaveValue('10');
  await expect(volume).toHaveValue('0.4');
});

test('лимит мягко завершает игру, а взрослый может начать новый сеанс', async ({ page }) => {
  await page.clock.install();
  await powerOn(page);
  await openAdultZone(page);
  await page.getByLabel('Лимит игры').selectOption('5');
  await page.getByRole('button', { name: 'Закрыть настройки' }).tap();
  await page.clock.fastForward(150_000);
  await expect(page.getByRole('meter', { name: 'Заряд телефона' })).toHaveAttribute(
    'aria-valuenow',
    /^(4[6-9]|5[0-4])$/,
  );
  await page.clock.fastForward(150_000);

  await expect(page.getByRole('img', { name: 'Телефон разрядился' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Телефон разрядился' })).toBeVisible();
  await openAdultZone(page);
  await page.getByRole('button', { name: 'Начать новую сессию' }).tap();
  await expect(page.getByTestId('phone-on')).toBeVisible();
  await expect(page.getByRole('meter', { name: 'Заряд телефона' })).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByRole('img', { name: 'Телефон разрядился' })).toHaveCount(0);
});

test('сброс прогресса требует подтверждения и очищает лестницы', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'allo.progress.v1',
      JSON.stringify({
        dialing: { step: 2, streak: 1 },
        reading: { step: 3, streak: 2 },
        incoming: { step: 1, streak: 1 },
        mode: 'letters',
        syllables: { МА: { merged: 2, automatic: 1, hints: 3 } },
      }),
    );
  });
  await page.clock.install();
  await powerOn(page);
  await openAdultZone(page);
  await page.getByRole('button', { name: 'Сбросить прогресс' }).tap();
  await expect(page.getByRole('button', { name: 'Сбросить всё' })).toBeVisible();
  await page.getByRole('button', { name: 'Отмена' }).tap();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('allo.progress.v1') ?? '{}').syllables?.МА?.merged))
    .toBe(2);
  await expect(page.getByRole('row', { name: /МА/ })).toContainText('2');
  await page.getByRole('button', { name: 'Сбросить прогресс' }).tap();
  await page.getByRole('button', { name: 'Сбросить всё' }).tap();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('allo.progress.v1') ?? '{}').dialing.step))
    .toBe(0);
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('allo.progress.v1') ?? '{}').mode))
    .toBe('digits');
  await expect
    .poll(() =>
      page.evaluate(
        () => Object.keys(JSON.parse(localStorage.getItem('allo.progress.v1') ?? '{}').syllables ?? {}).length,
      ),
    )
    .toBe(0);
  await expect(page.getByText('Статистика появится по мере игры.')).toBeVisible();
});
