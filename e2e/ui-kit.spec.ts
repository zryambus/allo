import { expect, test, type Page } from '@playwright/test';

// Скриншот-тесты UI-кита по галерее (ui.html). Эталоны зависят от ОС (шрифты, сглаживание),
// поэтому сравниваются только локально; в CI (Linux) снимки игнорируются, см. playwright.config.ts.
// Обновить эталоны после намеренного изменения вида: npx playwright test ui-kit --update-snapshots

const SECTIONS = [
  'keys',
  'keypad',
  'keypad-letters',
  'blend',
  'mode-switch',
  'number',
  'characters',
  'contacts',
  'buttons',
  'battery',
];
const SCREENS = ['home', 'outgoing', 'incoming', 'incoming-revealed', 'blend', 'in-call'];

// Смена только хэша — навигация внутри документа: ждём, пока React покажет экран.
async function openScreen(page: Page, id: string) {
  await page.goto(`/ui.html#only=${id}`);
  await page.locator('.g-only').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/ui.html');
  await page.evaluate(() => document.fonts.ready);
});

for (const id of SECTIONS) {
  test(`раздел ${id}`, async ({ page }) => {
    await expect(page.getByTestId(`section-${id}`)).toHaveScreenshot(`${id}.png`);
  });
}

for (const id of SCREENS) {
  test(`экран ${id}`, async ({ page }) => {
    await openScreen(page, id);
    await expect(page).toHaveScreenshot(`screen-${id}.png`);
  });
}

test('все кнопки не меньше 72px', async ({ page }) => {
  const small = await page.locator('button').evaluateAll((buttons) =>
    buttons
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { label: b.getAttribute('aria-label') ?? b.textContent, w: r.width, h: r.height };
      })
      .filter((b) => b.w < 72 || b.h < 72),
  );
  expect(small).toEqual([]);
});

test('экраны помещаются без прокрутки', async ({ page }) => {
  for (const id of SCREENS) {
    await openScreen(page, id);
    const overflow = await page.evaluate(() => {
      const root = document.querySelector('.g-only')!;
      return root.scrollHeight - root.clientHeight;
    });
    expect(overflow, id).toBeLessThanOrEqual(0);
  }
});

test('главный экран: набор номера по подсказке доводит до гудков', async ({ page }) => {
  await openScreen(page, 'home');
  await page.getByRole('button', { name: 'Мишка' }).tap();
  for (const digit of ['4', '5', '6']) {
    await page.getByRole('button', { name: digit, exact: true }).tap();
  }
  await expect(page.getByRole('button', { name: /Положить трубку/ })).toBeVisible();
});
