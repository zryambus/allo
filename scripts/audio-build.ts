// Озвучка контента: манифест (из src/content) → SpeechKit → ffmpeg → public/audio/<id>.mp3.
//
//   npm run audio:build             — сгенерировать новое и изменённое
//   npm run audio:build -- --force  — перегенерировать всё
//   npm run audio:build -- --only=blend-   — только клипы, чьи id начинаются так
//   npm run audio:build -- --dry    — показать, что изменится, ничего не делая
//
// Ручные записи кладутся в audio-overrides/<id>.(mp3|wav|m4a|ogg) и всегда важнее синтеза.
// Готовые mp3 и audio.lock.json коммитятся: сборке и CI ключ SpeechKit не нужен.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildManifest, type ClipSpec } from '../src/content/clips.ts';
import { parsePack } from '../src/content/schema.ts';
import { cutStretch, normalize } from './lib/audio-fx.mjs';
import { decode, segment } from './lib/segment.mjs';
import { synth } from './lib/yandex-tts.mjs';

/** Меняется при изменении обработки — тогда всё перегенерируется. */
const PIPELINE_VERSION = 1;
const OUT_DIR = 'public/audio';
const CACHE_DIR = '.tts-cache';
const OVERRIDES_DIR = 'audio-overrides';
const LOCK_FILE = 'audio.lock.json';
const OVERRIDE_EXT = ['.mp3', '.wav', '.m4a', '.ogg'];
const CONCURRENCY = 4;

interface Lock {
  version: number;
  clips: Record<string, { hash: string; source: 'tts' | 'override' }>;
}

interface Segment {
  kind: 'silence' | 'noise' | 'nasal' | 'vowel';
  start: number;
  end: number;
}

for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);

const args = process.argv.slice(2);
const force = args.includes('--force');
const dry = args.includes('--dry');
const only = args.find((a) => a.startsWith('--only='))?.slice(7);

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex').slice(0, 16);

const pack = parsePack(JSON.parse(await readFile('src/content/packs/ru.json', 'utf8')));
const manifest = buildManifest(pack);
const lock: Lock = existsSync(LOCK_FILE)
  ? (JSON.parse(await readFile(LOCK_FILE, 'utf8')) as Lock)
  : { version: PIPELINE_VERSION, clips: {} };
await mkdir(OUT_DIR, { recursive: true });
await mkdir(CACHE_DIR, { recursive: true });

function overrideFile(id: string): string | undefined {
  return OVERRIDE_EXT.map((ext) => path.join(OVERRIDES_DIR, id + ext)).find((f) => existsSync(f));
}

async function clipHash(clip: ClipSpec, override?: string): Promise<string> {
  if (override) return 'override-' + sha(await readFile(override));
  return sha(JSON.stringify({ v: PIPELINE_VERSION, voice: clip.voice, source: clip.source }));
}

/** Синтез с кэшем: один и тот же текст тем же голосом не запрашивается дважды. */
async function synthCached(text: string, voice: ClipSpec['voice'], speed?: number): Promise<string> {
  const params = { voice: voice.name, role: voice.role, speed: speed ?? voice.speed, pitchShift: voice.pitchShift };
  const file = path.join(CACHE_DIR, `${sha(JSON.stringify({ text, ...params }))}.mp3`);
  if (!existsSync(file)) await writeFile(file, await synth(text, params));
  return file;
}

/** Выбирает участок носителя. Бросает ошибку с подсказкой, если разбивка выглядит неправдоподобно. */
function pickSpan(clip: ClipSpec, segs: Segment[]): { start: number; end: number } {
  if (clip.source.kind !== 'carrier') throw new Error('not a carrier');
  const { part, cut, carrier } = clip.source;
  const voiced = segs.filter((s) => s.kind !== 'silence');
  if (!voiced.length) throw new Error(`${clip.id}: в носителе «${carrier}» нет речи`);
  const speechStart = voiced[0]!.start;
  // Согласная — все невокальные участки подряд от начала речи (у «ж», «з» звонкое начало + шум).
  const first = segs.indexOf(voiced[0]!);
  let k = first;
  while (k < segs.length && (segs[k]!.kind === 'noise' || segs[k]!.kind === 'nasal')) k++;
  const autoConsonant = k > first ? { start: speechStart, end: segs[k - 1]!.end } : undefined;
  const consonant = cut?.consonant ? { start: cut.consonant[0], end: cut.consonant[1] } : autoConsonant;
  const vowelAfter = (t: number) => voiced.find((s) => s.kind === 'vowel' && s.start >= t - 0.001);
  const vowel = cut?.vowel ? { start: cut.vowel[0], end: cut.vowel[1] } : vowelAfter(consonant?.end ?? speechStart);

  const check = (name: string, span: { start: number; end: number } | undefined, min: number, max: number) => {
    const len = span ? span.end - span.start : 0;
    if (!span || len < min || len > max) {
      throw new Error(
        `${clip.id}: не удалось уверенно найти ${name} в «${carrier}» ` +
          `(${span ? `${span.start.toFixed(2)}–${span.end.toFixed(2)} с` : 'нет'}). ` +
          `Разбивка: ${segs.map((s) => `${s.kind} ${s.start.toFixed(2)}–${s.end.toFixed(2)}`).join(', ')}. ` +
          `Укажите границы вручную в паке: "cut": { "consonant": [начало, конец], "vowel": [начало, конец] }.`,
      );
    }
    return span;
  };

  switch (part) {
    case 'consonant':
      return check('согласную', consonant, 0.04, 0.6);
    case 'blend': {
      const c = check('согласную', consonant, 0.04, 0.6);
      const v = check('гласную', vowel, 0.05, 0.7);
      return { start: c.start, end: v.end };
    }
    case 'syllable': {
      // На обычной скорости гласная коротка и разбивка дробнее: слог — от начала речи
      // до первой паузы, шума или длинного сонорного участка после начальной согласной.
      if (cut?.syllable) return check('слог', { start: cut.syllable[0], end: cut.syllable[1] }, 0.1, 0.8);
      let j = k;
      while (j < segs.length) {
        const s = segs[j]!;
        if (s.kind === 'silence' || s.kind === 'noise' || (s.kind === 'nasal' && s.end - s.start >= 0.04)) break;
        j++;
      }
      const end = j > k ? segs[j - 1]!.end : undefined;
      return check('слог', end ? { start: speechStart, end } : undefined, 0.12, 0.6);
    }
    case 'whole':
      return { start: speechStart, end: voiced.at(-1)!.end };
  }
}

async function generate(clip: ClipSpec, override: string | undefined, out: string): Promise<string> {
  if (override) {
    await normalize(override, out);
    return 'запись';
  }
  if (clip.source.kind === 'tts') {
    await normalize(await synthCached(clip.source.text, clip.voice), out);
    return 'синтез';
  }
  const carrierFile = await synthCached(clip.source.carrier, clip.voice, clip.source.speed);
  const segs = segment(decode(carrierFile)) as Segment[];
  const span = pickSpan(clip, segs);
  const tmp = path.join(CACHE_DIR, `${clip.id}.tmp.wav`);
  await cutStretch(carrierFile, span, clip.source.stretchTo, tmp);
  await normalize(tmp, out);
  await rm(tmp);
  return `носитель «${clip.source.carrier}» ${span.start.toFixed(2)}–${span.end.toFixed(2)} с`;
}

const selected = manifest.filter((c) => !only || c.id.startsWith(only));
const todo: { clip: ClipSpec; override?: string; hash: string }[] = [];
for (const clip of selected) {
  const override = overrideFile(clip.id);
  const hash = await clipHash(clip, override);
  const out = path.join(OUT_DIR, `${clip.id}.mp3`);
  if (!force && lock.clips[clip.id]?.hash === hash && existsSync(out)) continue;
  todo.push({ clip, override, hash });
}

// Файлы, которых больше нет в контенте.
const known = new Set(manifest.map((c) => `${c.id}.mp3`));
const orphans = (await readdir(OUT_DIR)).filter((f) => f.endsWith('.mp3') && !known.has(f));

console.log(
  `Клипов в контенте: ${manifest.length}. Нужно сгенерировать: ${todo.length}. Удалить лишних: ${orphans.length}.`,
);
if (dry) {
  todo.forEach(({ clip, override }) => console.log(`  ${clip.id}${override ? ' (запись)' : ''} — ${clip.say}`));
  orphans.forEach((f) => console.log(`  удалить ${f}`));
  process.exit(0);
}

const failures: string[] = [];
let next = 0;
async function worker() {
  while (next < todo.length) {
    const { clip, override, hash } = todo[next++]!;
    try {
      const how = await generate(clip, override, path.join(OUT_DIR, `${clip.id}.mp3`));
      lock.clips[clip.id] = { hash, source: override ? 'override' : 'tts' };
      console.log(`  ✓ ${clip.id} — ${how}`);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
      console.log(`  ✗ ${clip.id}`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

for (const f of orphans) {
  await rm(path.join(OUT_DIR, f));
  delete lock.clips[f.replace(/\.mp3$/, '')];
}
for (const id of Object.keys(lock.clips)) if (!known.has(`${id}.mp3`)) delete lock.clips[id];
lock.version = PIPELINE_VERSION;
lock.clips = Object.fromEntries(Object.entries(lock.clips).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(LOCK_FILE, JSON.stringify(lock, null, 2) + '\n');

if (failures.length) {
  console.error(`\nОшибки (${failures.length}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Готово.');
