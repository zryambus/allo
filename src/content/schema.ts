// Схема контент-пака (zod). Пак — это JSON (src/content/packs/<lang>.json), его можно править без кода.
// Модуль без зависимостей от браузера и Vite: его импортируют и игра, и Node-скрипты озвучки (scripts/*.ts),
// поэтому относительные импорты здесь — с расширением .ts.
import { z } from 'zod';
import { SPECIES } from '../ui/character/species.ts';

export const Lang = z.enum(['ru', 'en']);

/** Голос SpeechKit. pitchShift — сдвиг высоты в Гц (персонажи звучат по-разному). */
export const Voice = z.object({
  name: z.string(),
  role: z.string().optional(),
  speed: z.number().min(0.5).max(2).optional(),
  pitchShift: z.number().min(-1000).max(1000).optional(),
});

/** Ручные границы звука в слове-носителе (секунды), если автоматическая разбивка ошиблась. */
export const Cut = z.object({
  consonant: z.tuple([z.number(), z.number()]).optional(),
  vowel: z.tuple([z.number(), z.number()]).optional(),
  /** Чёткий слог в носителе на обычной скорости (скорость 1, поэтому свои границы). */
  syllable: z.tuple([z.number(), z.number()]).optional(),
});

const Upper = z.string().regex(/^[А-ЯЁA-Z]+$/u, 'заглавные буквы без пробелов');

export const Letter = z.object({
  char: Upper.length(1),
  lang: Lang,
  /**
   * vowel — гласная; continuant — тянущаяся согласная (её можно тянуть: «ммм»);
   * plosive — взрывная (п, т, к…): отдельного протяжного звука у неё нет, только в слогах.
   */
  kind: z.enum(['vowel', 'continuant', 'plosive']),
  /** Слог, из носителя которого вырезается звук согласной (обычно «<буква>А»). */
  soundFrom: Upper.optional(),
});

export const Syllable = z.object({
  text: Upper,
  lang: Lang,
  /**
   * Слово-носитель, начинающееся с этого слога под ударением: TTS читает отдельный слог по буквам
   * («са» → «эс-а»), а в слове произносит правильно. Для пар гласных — сама пара («ау»).
   */
  carrier: z.string().regex(/^[а-яёa-z+]+$/u, 'строчные буквы, ударение — «+» перед гласной'),
  /** Есть ли протяжное слияние («мммааа»): только для тянущихся согласных и пар гласных. */
  blend: z.boolean(),
  cut: Cut.optional(),
});

export const Word = z.object({
  text: Upper,
  lang: Lang,
  syllables: z.array(Upper).min(1),
  /** Индекс ударного слога. */
  stress: z.number().int().min(0),
  /** Текст для TTS, если без него ударение ставится неверно (SpeechKit: «+» перед ударной гласной). */
  tts: z.string().optional(),
  /** Ожидаемая длительность произнесения каждого слога во входящем звонке, мс. */
  incomingMs: z.array(z.number().int().min(250).max(4000)).optional(),
});

export const Character = z.object({
  id: z.string(),
  species: z.enum(SPECIES as [string, ...string[]]),
  /** Как персонажа называют вслух («Котик»). */
  name: z.string(),
  /** Имя в родительном падеже — для фраз «Набери номер Котика». */
  nameGenitive: z.string(),
  voice: Voice,
});

/** Реплики разговора. Несколько вариантов — чтобы не надоедало. */
export const Lines = z.object({
  greeting: z.array(z.string()).min(1),
  /** Короткий рассказ о себе после приветствия; в разговоре звучит один случайный. */
  chat: z.array(z.string()).default([]),
  /** Просьбы к ребёнку; в разговоре — одна случайная. */
  actions: z.array(z.object({ kind: z.enum(['wave', 'tap']), prompt: z.string() })).min(1),
  praise: z.array(z.string()).min(1),
  goodbye: z.array(z.string()).min(1),
});

export type LineKind = 'greeting' | 'chat' | 'action' | 'praise' | 'goodbye';

export const Contact = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  character: z.string(),
  /** Полный номер. На ступени с длиной n набираются первые n цифр, поэтому первые цифры у всех разные. */
  number: z.string().regex(/^\d{5}$/),
  /** Слово-имя для режима «Буквы» (из words), если оно есть. */
  word: Upper.optional(),
  lines: Lines,
});

export const DialingStep = z.object({
  length: z.number().int().min(1).max(5),
  /** always — следующая цифра подсвечена сразу; afterPause — только после паузы. */
  hint: z.enum(['always', 'afterPause']),
});

export const ReadingStep = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sounds'), letters: z.array(Upper).min(1) }),
  z.object({ kind: z.literal('vowel-pairs'), syllables: z.array(Upper).min(1) }),
  z.object({ kind: z.literal('syllables'), syllables: z.array(Upper).min(1) }),
  z.object({ kind: z.literal('words'), words: z.array(Upper).min(1) }),
]);

export const Pack = z.object({
  lang: Lang,
  /** Ведущий голос (диктор, служебные фразы, буквы, слоги, слова). */
  narrator: Voice,
  digits: z.record(z.string().regex(/^\d$/), z.string()),
  letters: z.array(Letter),
  syllables: z.array(Syllable),
  words: z.array(Word),
  characters: z.array(Character),
  contacts: z.array(Contact),
  /** Служебные фразы диктора: ключ → текст. */
  phrases: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), z.string()),
  ladders: z.object({
    dialing: z.array(DialingStep).min(1),
    reading: z.array(ReadingStep).min(1),
  }),
});

export type Lang = z.infer<typeof Lang>;
export type Voice = z.infer<typeof Voice>;
export type Cut = z.infer<typeof Cut>;
export type Letter = z.infer<typeof Letter>;
export type Syllable = z.infer<typeof Syllable>;
export type Word = z.infer<typeof Word>;
export type Character = z.infer<typeof Character>;
export type Lines = z.infer<typeof Lines>;
export type Contact = z.infer<typeof Contact>;
export type DialingStep = z.infer<typeof DialingStep>;
export type ReadingStep = z.infer<typeof ReadingStep>;
export type Pack = z.infer<typeof Pack>;

/**
 * Разбирает пак и проверяет связи, которые схема одна не видит: слова состоят из известных слогов,
 * буквы слогов известны, контакты ссылаются на существующих персонажей и т. д.
 */
export function parsePack(raw: unknown): Pack {
  return Pack.superRefine((pack, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
    const letters = new Map(pack.letters.map((l) => [l.char, l]));
    const syllables = new Set(pack.syllables.map((s) => s.text));
    const words = new Set(pack.words.map((w) => w.text));
    const characters = new Set(pack.characters.map((c) => c.id));

    for (let d = 0; d <= 9; d++) if (!pack.digits[String(d)]) issue(['digits'], `нет слова для цифры ${d}`);

    pack.letters.forEach((l, i) => {
      if (l.kind === 'continuant' && !l.soundFrom) issue(['letters', i], `${l.char}: у тянущейся нужен soundFrom`);
      if (l.soundFrom && !syllables.has(l.soundFrom)) issue(['letters', i], `${l.char}: нет слога ${l.soundFrom}`);
      if (l.soundFrom && !l.soundFrom.startsWith(l.char)) issue(['letters', i], `${l.char}: слог не с этой буквы`);
    });

    pack.syllables.forEach((s, i) => {
      for (const ch of s.text) if (!letters.has(ch)) issue(['syllables', i], `${s.text}: неизвестная буква ${ch}`);
      const first = letters.get(s.text[0]!);
      const pair = [...s.text].every((ch) => letters.get(ch)?.kind === 'vowel');
      if (s.blend && !(first?.kind === 'continuant' || pair)) {
        issue(['syllables', i], `${s.text}: протяжное слияние только для тянущихся согласных и пар гласных`);
      }
    });

    pack.words.forEach((w, i) => {
      if (w.syllables.join('') !== w.text) issue(['words', i], `${w.text}: слоги не складываются в слово`);
      if (w.stress >= w.syllables.length) issue(['words', i], `${w.text}: ударение вне слова`);
      if (w.incomingMs && w.incomingMs.length !== w.syllables.length) {
        issue(['words', i, 'incomingMs'], `${w.text}: тайминг нужен для каждого слога`);
      }
      // Односложные закрытые слова (КОТ) — сами себе слог; многосложные — из известных слогов.
      if (w.syllables.length > 1) {
        for (const s of w.syllables) if (!syllables.has(s)) issue(['words', i], `${w.text}: нет слога ${s}`);
      }
      for (const ch of w.text) if (!letters.has(ch)) issue(['words', i], `${w.text}: неизвестная буква ${ch}`);
    });

    const firstDigits = new Set<string>();
    pack.contacts.forEach((c, i) => {
      if (!characters.has(c.character)) issue(['contacts', i], `${c.id}: нет персонажа ${c.character}`);
      if (c.word && !words.has(c.word)) issue(['contacts', i], `${c.id}: нет слова ${c.word}`);
      if (firstDigits.has(c.number[0]!)) issue(['contacts', i], `${c.id}: первая цифра номера уже занята`);
      firstDigits.add(c.number[0]!);
    });

    pack.ladders.reading.forEach((step, i) => {
      const refs = 'letters' in step ? step.letters : 'words' in step ? step.words : step.syllables;
      const known = 'letters' in step ? new Set(letters.keys()) : 'words' in step ? words : syllables;
      for (const r of refs) if (!known.has(r)) issue(['ladders', 'reading', i], `неизвестно: ${r}`);
      if (step.kind === 'sounds') {
        for (const r of step.letters) {
          if (letters.get(r)?.kind === 'plosive') issue(['ladders', 'reading', i], `${r}: у взрывной нет звука`);
        }
      }
    });
  }).parse(raw);
}
