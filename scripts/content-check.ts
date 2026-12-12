// Проверка контента перед сборкой: пак проходит схему, у каждого клипа есть mp3.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { buildManifest } from '../src/content/clips.ts';
import { parsePack } from '../src/content/schema.ts';

const pack = parsePack(JSON.parse(await readFile('src/content/packs/ru.json', 'utf8')));
const manifest = buildManifest(pack);
const missing = manifest.filter((c) => !existsSync(`public/audio/${c.id}.mp3`)).map((c) => c.id);
if (missing.length) {
  console.error(`Нет озвучки для ${missing.length} клипов (npm run audio:build): ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Контент в порядке: ${manifest.length} клипов.`);
