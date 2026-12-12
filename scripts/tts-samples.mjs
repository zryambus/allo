// Генерирует пробные образцы голосов Yandex SpeechKit (API v3 REST) для сравнения на слух.
// Запуск: node --env-file=.env scripts/tts-samples.mjs [voice:role ...]
import { mkdir, writeFile } from 'node:fs/promises';

import { synth } from './lib/yandex-tts.mjs';

const OUT = 'audio-samples';

const DEFAULT_VOICES = ['masha:friendly', 'dasha:friendly', 'lera:friendly', 'marina:friendly', 'jane:good'];

// Тестовый набор: фраза персонажа, слова, слоги и самое трудное — изолированные и протяжные звуки.
const PHRASES = [
  { id: 'phrase', text: 'Привет! Это Котик звонит. Помаши мне лапкой!' },
  { id: 'words', text: 'Мама. Лиса. Кот.' },
  { id: 'syllables', text: 'Ма. Са. Ну.' },
  { id: 'sound-m', text: 'ммммм' },
  { id: 'sound-s', text: 'ссссс' },
  { id: 'blend-ma', text: 'мммммаааа' },
  { id: 'blend-au', text: 'аааауууу' },
];

const voices = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_VOICES;
await mkdir(OUT, { recursive: true });
for (const spec of voices) {
  const [voice, role] = spec.split(':');
  for (const p of PHRASES) {
    const file = `${OUT}/${voice}${role ? '-' + role : ''}__${p.id}.mp3`;
    try {
      const audio = await synth(p.text, { voice, role });
      await writeFile(file, audio);
      console.log('ok  ', file, audio.length);
    } catch (e) {
      console.log('FAIL', file, e.message);
    }
  }
}
