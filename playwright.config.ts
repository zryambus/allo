import { defineConfig, devices } from '@playwright/test';

// E2E идут против продакшен-сборки (vite preview), чтобы проверять и PWA-манифест.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // Эталонные скриншоты сняты на Windows; на Linux в CI шрифты рисуются иначе — сравниваем только локально.
  ignoreSnapshots: !!process.env.CI,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    // Бесконечные анимации (пульсация кнопок) не дают Playwright дождаться «стабильного» элемента.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
