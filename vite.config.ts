/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages отдаёт сайт из подпапки /<repo>/, поэтому CI передаёт BASE_PATH.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  build: {
    // Вторая страница — галерея UI-кита для разработки и скриншот-тестов (/ui.html).
    rolldownOptions: { input: { main: 'index.html', gallery: 'ui.html' } },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Алло!',
        short_name: 'Алло!',
        description: 'Игра-телефон: цифры, буквы и первые слоги',
        lang: 'ru',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        background_color: '#ffe8a3',
        theme_color: '#ffe8a3',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Игра должна целиком работать офлайн после первой загрузки, включая звуки.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,mp3,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Галерея не нужна ребёнку офлайн.
        globIgnores: ['**/ui.html', '**/gallery-*.{js,css}'],
        // Иначе service worker отдаёт index.html на любую навигацию, и вместо галереи открывается игра.
        navigateFallbackDenylist: [/\/ui\.html/],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
