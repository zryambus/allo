import { expect, test, type Page } from '@playwright/test';

const INCOMING_DELAY = 180_001;

async function powerOn(page: Page) {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
}

test('входящий ждёт, пока ребёнок набирает номер', async ({ page }) => {
  await powerOn(page);

  await page.getByRole('button', { name: 'Котик' }).tap();
  await page.clock.fastForward(INCOMING_DELAY);

  await expect(page.getByRole('button', { name: 'Ответить' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Котик' })).toBeVisible();

  const nextDigit = page.locator('button[data-state="hint"]');
  for (let i = 0; i < 2; i++) {
    await expect(nextDigit).toBeVisible();
    await nextDigit.tap();
  }
  await expect(page.getByRole('button', { name: 'Положить трубку, Котик' })).toBeVisible();
});

test('первая ступень читает имя караоке и ответ переводит к разговору', async ({ page }) => {
  await powerOn(page);
  await page.clock.fastForward(INCOMING_DELAY);

  await expect(page.getByRole('button', { name: 'Ответить' })).toBeVisible();
  await expect(page.locator('[data-active="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'Ответить' }).tap();

  await expect(page.getByRole('button', { name: /^Положить трубку/ })).toBeVisible();
});

test('на второй ступени ребёнок нажимает слоги сам', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'allo.progress.v1',
      JSON.stringify({
        dialing: { step: 0, streak: 0 },
        reading: { step: 0, streak: 0 },
        mode: 'digits',
        incoming: { step: 1, streak: 0 },
      }),
    );
  });
  await powerOn(page);
  await page.clock.fastForward(INCOMING_DELAY);

  await expect(page.getByRole('button', { name: 'КОТ' })).toBeVisible();
  await expect(page.locator('[data-active="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Отклонить' }).tap();
  await expect(page.getByRole('button', { name: 'Котик' })).toBeVisible();

  await page.clock.fastForward(170_000);
  await expect(page.getByRole('button', { name: 'Ответить' })).toHaveCount(0);
  await page.clock.fastForward(INCOMING_DELAY - 170_000);

  await expect(page.getByRole('button', { name: 'МИ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ША' })).toBeVisible();
  await expect(page.locator('[data-active="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'МИ' }).tap();
  await expect(page.getByRole('button', { name: 'МИ' })).toHaveAttribute('data-active', 'true');
  await page.getByRole('button', { name: 'ША' }).tap();
  await expect(page.getByRole('button', { name: 'ША' })).toHaveAttribute('data-active', 'true');
});

test('режим «Буквы» ждёт конца задания и предлагает звонок между буквами', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'allo.progress.v1',
      JSON.stringify({
        dialing: { step: 0, streak: 0 },
        reading: { step: 0, streak: 0 },
        mode: 'letters',
        incoming: { step: 0, streak: 0 },
      }),
    );
  });
  await powerOn(page);

  const firstLetter = page.getByRole('button', { name: 'М', exact: true });
  await expect(firstLetter).toBeVisible();
  await page.clock.fastForward(INCOMING_DELAY);

  await expect(page.getByRole('button', { name: 'Ответить' })).toHaveCount(0);
  await expect(firstLetter).toBeVisible();
  await firstLetter.tap();
  await page.clock.runFor(5_000);

  await expect(page.getByRole('button', { name: 'Ответить' })).toBeVisible();
  await expect(firstLetter).toBeHidden();
  await page.getByRole('button', { name: 'Отклонить' }).tap();
  await expect(firstLetter).toBeVisible();
});
