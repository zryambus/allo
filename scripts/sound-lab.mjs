// Делает изолированные протяжные звуки («ммм») и протяжные слияния («мммааа») из синтезированных слов.
// TTS читает отдельное «м» как название буквы («эм»), а в слове произносит звук правильно, поэтому
// вырезаем звук из слова-носителя. Носитель синтезируется замедленно (speed 0.5 — минимум SpeechKit:
// модель сама тянет согласную ~0,3 с), затем при желании дотягиваем по времени одним из методов.
// Запуск: node --env-file=.env scripts/sound-lab.mjs
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { synth } from './lib/yandex-tts.mjs';
import { decode, segment, firstConsonantVowel } from './lib/segment.mjs';

const OUT = 'audio-samples/slow';
const SRC = `${OUT}/src`;
const SPEED = 0.5;

// Слово-носитель начинается с нужного слога (согласная + гласная).
const SYLLABLES = [
  { id: 'ma', sound: 'm', carrier: 'мама' },
  { id: 'sa', sound: 's', carrier: 'сам' },
  { id: 'na', sound: 'n', carrier: 'нам' },
  { id: 'sha', sound: 'sh', carrier: 'шар' },
  { id: 'la', sound: 'l', carrier: 'лапа' },
];
const VOWEL_PAIRS = [{ id: 'au', carrier: 'ау' }];

// Методы дотягивания (целевая длина в секундах; 0 — без растягивания):
//   natural    — как произнесла модель на минимальной скорости, без обработки;
//   atempo     — WSOLA (ffmpeg atempo): склеивает похожие куски волны, хорошо для речи;
//   rubberband — фазовый вокодер: ровнее, но может звучать «металлически».
const METHODS = {
  natural: { consonant: 0, vowel: 0, pair: 0 },
  atempo: { consonant: 0.8, vowel: 0.5, pair: 1.2 },
  rubberband: { consonant: 0.8, vowel: 0.5, pair: 1.2 },
};

const exists = (f) =>
  access(f).then(
    () => true,
    () => false,
  );
const duration = (f) =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

async function carrier(text, id) {
  const file = `${SRC}/${id}.mp3`;
  if (!(await exists(file))) await writeFile(file, await synth(text, { speed: SPEED }));
  return file;
}

function atempoChain(tempo) {
  const parts = [];
  while (tempo < 0.5) {
    parts.push('atempo=0.5');
    tempo /= 0.5;
  }
  parts.push(`atempo=${tempo.toFixed(4)}`);
  return parts.join(',');
}

// Вырезает участок и растягивает до target секунд. Второй проход поправляет темп по фактической длине.
function render(input, seg, method, target, out) {
  const trim = `atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS`;
  const len = seg.end - seg.start;
  if (!target || target <= len) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', trim, '-ac', '1', out]);
    return out;
  }
  let tempo = len / target;
  for (let pass = 0; pass < 2; pass++) {
    const fx =
      method === 'atempo' ? atempoChain(tempo) : `rubberband=tempo=${tempo.toFixed(4)}:transients=smooth:window=long`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', `${trim},${fx}`, '-ac', '1', out]);
    tempo *= duration(out) / target;
  }
  return out;
}

function ffmpeg(inputs, filter, out) {
  const args = [
    '-v',
    'error',
    '-y',
    ...inputs.flatMap((i) => ['-i', i]),
    '-filter_complex',
    filter,
    '-ac',
    '1',
    '-b:a',
    '96k',
    out,
  ];
  execFileSync('ffmpeg', args);
}

const FADE_IN = 'afade=t=in:d=0.04';
const FADE_OUT = 'areverse,afade=t=in:d=0.12,areverse';

await mkdir(SRC, { recursive: true });
const report = [];

for (const s of SYLLABLES) {
  const file = await carrier(s.carrier, s.id);
  const { consonant: c, vowel: v } = firstConsonantVowel(segment(decode(file)));
  report.push({ id: s.id, consonant: +(c.end - c.start).toFixed(2), vowel: +(v.end - v.start).toFixed(2) });
  for (const [method, t] of Object.entries(METHODS)) {
    const dir = `${OUT}/${method}`;
    await mkdir(dir, { recursive: true });
    const cWav = render(file, c, method, t.consonant, `${SRC}/${s.id}-${method}-c.wav`);
    ffmpeg([cWav], `[0]${FADE_IN},${FADE_OUT}`, `${dir}/sound-${s.sound}.mp3`);
    // Слияние — непрерывный кусок «согласная + гласная» из слова: естественный переход между звуками
    // сохраняется (склейка двух отдельных кусков его теряет).
    const span = { start: c.start, end: v.end };
    const bWav = render(file, span, method, t.consonant + t.vowel, `${SRC}/${s.id}-${method}-b.wav`);
    ffmpeg([bWav], `[0]${FADE_IN},${FADE_OUT}`, `${dir}/blend-${s.id}.mp3`);
  }
}

for (const p of VOWEL_PAIRS) {
  const file = await carrier(p.carrier, p.id);
  const voiced = segment(decode(file)).filter((x) => x.kind !== 'silence');
  const span = { start: voiced[0].start, end: voiced.at(-1).end };
  for (const [method, t] of Object.entries(METHODS)) {
    const wav = render(file, span, method, t.pair, `${SRC}/${p.id}-${method}.wav`);
    ffmpeg([wav], `[0]${FADE_IN},${FADE_OUT}`, `${OUT}/${method}/blend-${p.id}.mp3`);
  }
}

console.table(report);
