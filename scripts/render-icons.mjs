// Рисует PNG-иконки PWA из SVG (через Chromium из Playwright).
// Запуск: node scripts/render-icons.mjs
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const svg = await readFile('public/favicon.svg', 'utf8');
// Маскируемая иконка: квадрат без скругления, рисунок в безопасной зоне (75%).
const maskable = svg
  .replace('rx="112"', '')
  .replace(/(<circle[\s\S]*<\/svg>)/, '<g transform="translate(256 256) scale(0.75) translate(-256 -256)">$1')
  .replace('</svg>', '</g></svg>');

const targets = [
  { src: svg, size: 192, out: 'public/icon-192.png' },
  { src: svg, size: 512, out: 'public/icon-512.png' },
  { src: maskable, size: 512, out: 'public/icon-maskable-512.png' },
  { src: maskable, size: 180, out: 'public/apple-touch-icon.png' },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{width:${t.size}px;height:${t.size}px;display:block}</style>${t.src}`,
  );
  await page.screenshot({ path: t.out, omitBackground: true });
  console.log('ok', t.out);
}
await browser.close();
