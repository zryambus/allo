// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildManifest, clipId, incomingCallers, slug } from './clips.ts';
import { parsePack, type Pack } from './schema.ts';

const ru = JSON.parse(readFileSync('src/content/packs/ru.json', 'utf8')) as Pack;

const pack = parsePack(ru);
const manifest = buildManifest(pack);

describe('русский пак', () => {
  it('проходит схему и проверки связей', () => {
    expect(pack.contacts).toHaveLength(6);
    expect(pack.syllables.length).toBeGreaterThanOrEqual(15);
    expect(pack.words.length).toBeGreaterThanOrEqual(10);
  });

  it('у каждого клипа уникальный id и есть mp3 в public/audio', () => {
    const ids = manifest.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const missing = ids.filter((id) => !existsSync(`public/audio/${id}.mp3`));
    expect(missing, 'запустите npm run audio:build').toEqual([]);
  });

  it('озвучка соответствует текущему контенту (audio.lock.json)', () => {
    const lock = JSON.parse(readFileSync('audio.lock.json', 'utf8')) as { clips: Record<string, unknown> };
    expect(Object.keys(lock.clips).sort()).toEqual(manifest.map((c) => c.id).sort());
  });

  it('у взрывных согласных нет протяжного звука и слияния', () => {
    const plosives = pack.letters.filter((l) => l.kind === 'plosive').map((l) => l.char);
    for (const p of plosives) {
      expect(manifest.some((c) => c.id === clipId.sound(p))).toBe(false);
      expect(manifest.some((c) => c.id === clipId.blend(`${p}А`))).toBe(false);
    }
  });

  it('первые цифры номеров разные, чтобы короткие ступени не путались', () => {
    const first = pack.contacts.map((c) => c.number[0]);
    expect(new Set(first).size).toBe(first.length);
  });

  it('входящие звонки используют размеченные имена и существующие клипы', () => {
    const callers = incomingCallers(pack);
    expect(callers.map(({ contact }) => contact.id)).toEqual(['cat', 'bear', 'fox', 'owl']);
    for (const caller of callers) {
      expect(manifest.some((clip) => clip.id === caller.wordClipId)).toBe(true);
      expect(caller.syllables.every(({ clipId: id }) => manifest.some((clip) => clip.id === id))).toBe(true);
      expect(caller.syllables.every(({ blendClipId: id }) => !id || manifest.some((clip) => clip.id === id))).toBe(
        true,
      );
      expect(caller.syllables.every(({ durationMs }) => durationMs >= 250)).toBe(true);
    }
  });
});

describe('проверки связей', () => {
  const clone = () => structuredClone(ru);

  it('слово из неизвестного слога отвергается', () => {
    const bad = clone();
    bad.words.push({ text: 'КУКА', lang: 'ru', syllables: ['КУ', 'КА'], stress: 0 } as never);
    expect(() => parsePack(bad)).toThrow(/нет слога КУ/);
  });

  it('контакт с несуществующим персонажем отвергается', () => {
    const bad = clone();
    bad.contacts[0]!.character = 'dragon';
    expect(() => parsePack(bad)).toThrow(/нет персонажа dragon/);
  });

  it('тайминг входящего имени должен совпадать с числом слогов', () => {
    const bad = clone();
    bad.words.find((word) => word.text === 'МИША')!.incomingMs = [900];
    expect(() => parsePack(bad)).toThrow(/тайминг нужен для каждого слога/);
  });

  it('протяжное слияние со взрывной отвергается', () => {
    const bad = clone();
    bad.syllables.find((s) => s.text === 'ПА')!.blend = true;
    expect(() => parsePack(bad)).toThrow(/протяжное слияние/);
  });
});

it('транслитерация id', () => {
  expect(slug('ША')).toBe('sha');
  expect(slug('ЖА')).toBe('zha');
  expect(clipId.word('МИША')).toBe('word-misha');
});
