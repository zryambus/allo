import { expect, test, type Page } from '@playwright/test';

// Проверка аудиодвижка в настоящих браузерах через демо в галерее (раздел «Звук»).
interface EngineProbe {
  state: string;
  activeCount(channel: 'voice' | 'fx' | 'loop'): number;
}

const probe = (page: Page) =>
  page.evaluate(() => {
    const e = (window as unknown as { __alloAudio: EngineProbe }).__alloAudio;
    return { state: e.state, voice: e.activeCount('voice'), loop: e.activeCount('loop') };
  });

test.describe('с Web Audio', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/ui.html');
    // В сборке WebKit от Playwright под Windows нет Web Audio (в Safari на iPhone и в WebKit под Linux он есть).
    const supported = await page.evaluate(() => typeof AudioContext !== 'undefined');
    test.skip(!supported, 'в этом браузере нет Web Audio');
  });

  test('касание включает звук, клавиши играют тон без ошибок', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const demo = page.getByTestId('section-audio');
    await demo.getByRole('button', { name: '5', exact: true }).tap();
    await expect.poll(async () => (await probe(page)).state).toBe('running');
    await expect(demo.getByText('dtmf:5: ended')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('новая последовательность прерывает старую — одновременно звучит одна', async ({ page }) => {
    const demo = page.getByTestId('section-audio');
    const sequence = demo.getByRole('button', { name: /Последовательность|Шаг/ });
    await sequence.tap();
    await sequence.tap();
    await expect(demo.getByText('sequence: interrupted')).toBeVisible();
    expect((await probe(page)).voice).toBe(1);
    await expect(demo.getByText('sequence: ended')).toBeVisible({ timeout: 5000 });
  });

  test('гудки играют до остановки', async ({ page }) => {
    const demo = page.getByTestId('section-audio');
    await demo.getByRole('button', { name: 'Гудки' }).tap();
    await expect.poll(async () => (await probe(page)).loop).toBe(1);
    await demo.getByRole('button', { name: 'Стоп гудки' }).tap();
    await expect.poll(async () => (await probe(page)).loop).toBe(0);
  });

  test('отсутствующий файл не ломает игру', async ({ page }) => {
    const demo = page.getByTestId('section-audio');
    await demo.getByRole('button', { name: 'Нет файла' }).tap();
    await expect(demo.getByText('nonexistent: missing')).toBeVisible();
  });

  test('озвучка из контента загружается и играет', async ({ page }) => {
    const demo = page.getByTestId('section-audio');
    await demo.getByRole('button', { name: '5', exact: true }).tap();
    await expect.poll(async () => (await probe(page)).state).toBe('running');
    const results = await page.evaluate(() => {
      const e = (
        window as unknown as { __alloAudio: { play(id: string, options: { channel: string }): Promise<string> } }
      ).__alloAudio;
      return Promise.all(['sound-m', 'blend-ma', 'syl-ma', 'word-mama'].map((id) => e.play(id, { channel: 'fx' })));
    });
    expect(results).toEqual(['ended', 'ended', 'ended', 'ended']);
  });
});

test('без Web Audio игра работает молча и без ошибок', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as Partial<Window & typeof globalThis>).AudioContext;
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await page.getByRole('button', { name: 'Включить телефон' }).tap();
  await expect(page.getByTestId('phone-on')).toBeVisible();

  await page.goto('/ui.html');
  const demo = page.getByTestId('section-audio');
  await demo.getByRole('button', { name: '5', exact: true }).tap();
  await expect(demo.getByText('dtmf:5: missing')).toBeVisible();
  expect((await probe(page)).state).toBe('unavailable');
  expect(errors).toEqual([]);
});
