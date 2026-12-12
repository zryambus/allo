// Список для ручной записи: какие клипы пока синтезированы временно и что в них должно звучать.
//
//   npm run audio:script
//
// Пишет audio-overrides/README.md (памятка + таблица, коммитится) и audio-samples/listen.html —
// страницу, где можно прослушать все текущие клипы (открыть в браузере, не коммитится).
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { buildManifest } from '../src/content/clips.ts';
import { parsePack } from '../src/content/schema.ts';

const OVERRIDE_EXT = ['.mp3', '.wav', '.m4a', '.ogg'];
const pack = parsePack(JSON.parse(await readFile('src/content/packs/ru.json', 'utf8')));
const manifest = buildManifest(pack);
const recorded = (id: string) => OVERRIDE_EXT.some((ext) => existsSync(`audio-overrides/${id}${ext}`));

const recordable = manifest.filter((c) => c.recordable);
const done = recordable.filter((c) => recorded(c.id)).length;

const hint = (id: string) => {
  if (id.startsWith('sound-')) return 'один звук, ровно и протяжно, ~1 с';
  if (id.startsWith('blend-')) return 'согласная тянется и без паузы переходит в гласную, ~1,5 с';
  return '';
};

const rows = recordable.map((c) => `| ${recorded(c.id) ? '✅' : '⬜'} | \`${c.id}\` | ${c.say} | ${hint(c.id)} |`);

const readme = `# Ручные записи

Файл \`<id>.mp3\` (или \`.wav\`, \`.m4a\`, \`.ogg\`) в этой папке заменяет синтезированный клип с тем же id.
После добавления записей запустить \`npm run audio:build\`: он обрежет тишину, выровняет громкость
и положит результат в \`public/audio/\`. Исходники отсюда в игру не попадают.

Как записывать:

- тихая комната, телефон или микрофон в 15–20 см ото рта, один дубль на файл;
- произносить **звук**, а не название буквы: «ммм», а не «эм»;
- в тянущихся слияниях не делать паузы между согласной и гласной: «мммааа», а не «м-а»;
- одинаковая громкость и интонация для всех звуков, спокойно и дружелюбно;
- тишину по краям оставить — её обрежет сборка.

Записано: ${done} из ${recordable.length}. Список обновляется командой \`npm run audio:script\`.

| | id | что сказать | как |
|---|---|---|---|
${rows.join('\n')}
`;

await mkdir('audio-overrides', { recursive: true });
await writeFile('audio-overrides/README.md', readme);

const groups = new Map<string, typeof manifest>();
for (const c of manifest) {
  const group = c.id.split('-')[0]!;
  groups.set(group, [...(groups.get(group) ?? []), c]);
}
const escape = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const html = `<!doctype html>
<meta charset="utf-8">
<title>Озвучка «Алло!»</title>
<style>
  body { font: 16px system-ui, sans-serif; margin: 24px; max-width: 900px; }
  section { margin-bottom: 24px; }
  button { font: inherit; margin: 3px; padding: 6px 10px; border-radius: 8px; border: 1px solid #bbb; background: #fff; cursor: pointer; }
  button.rec { border-color: #e0a000; background: #fff6dc; }
  button.playing { background: #c9f0c9; }
</style>
<h1>Озвучка «Алло!»</h1>
<p>Жёлтые — временный синтез, их нужно записать вручную (audio-overrides/README.md).</p>
${[...groups]
  .map(
    ([group, clips]) =>
      `<section><h2>${group}</h2>${clips
        .map(
          (c) =>
            `<button class="${c.recordable ? 'rec' : ''}" data-id="${c.id}" title="${c.id}">${escape(c.say)}</button>`,
        )
        .join('')}</section>`,
  )
  .join('\n')}
<script>
  const audio = new Audio();
  let current;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    current?.classList.remove('playing');
    current = b;
    b.classList.add('playing');
    audio.src = '../public/audio/' + b.dataset.id + '.mp3';
    audio.play();
  });
  audio.addEventListener('ended', () => current?.classList.remove('playing'));
</script>
`;
await mkdir('audio-samples', { recursive: true });
await writeFile('audio-samples/listen.html', html);

console.log(`Записано вручную: ${done} из ${recordable.length}.`);
console.log('Памятка: audio-overrides/README.md, прослушать всё: audio-samples/listen.html');
