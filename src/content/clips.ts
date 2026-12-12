// id аудиоклипов и манифест озвучки, выводимые из контент-пака.
// Игра ищет клипы по этим id (public/audio/<id>.mp3), скрипт scripts/audio-build.ts их генерирует.
import type { Contact, Cut, Lines, Pack, Voice } from './schema.ts';

const TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'j',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'eh',
  ю: 'yu',
  я: 'ya',
};

/** Кириллица → латиница для имён файлов: «ША» → «sha». */
export function slug(text: string): string {
  return [...text.toLowerCase()].map((ch) => TRANSLIT[ch] ?? ch).join('');
}

export const clipId = {
  digit: (d: string) => `digit-${d}`,
  /** Звук буквы (протяжный для тянущихся и гласных). */
  sound: (letter: string) => `sound-${slug(letter)}`,
  /** Протяжное слияние слога: «мммааа». */
  blend: (syllable: string) => `blend-${slug(syllable)}`,
  /** Чёткий слог: «ма». */
  syllable: (syllable: string) => `syl-${slug(syllable)}`,
  word: (word: string) => `word-${slug(word)}`,
  phrase: (key: string) => `phrase-${key}`,
  line: (contact: string, kind: keyof Lines, index: number) => `line-${contact}-${kind}-${index + 1}`,
};

/** Как получить клип. */
export type ClipSource =
  /** Прочитать текст голосом. */
  | { kind: 'tts'; text: string }
  /**
   * Вырезать из слова-носителя, синтезированного на скорости speed:
   * consonant — первая согласная; syllable — от начала речи до конца первой гласной;
   * blend — согласная + гласная одним куском; whole — вся речь (пары гласных, отдельные гласные).
   * stretchTo — дотянуть по времени до стольких секунд (rubberband), без него — как есть.
   */
  | {
      kind: 'carrier';
      carrier: string;
      speed: number;
      part: 'consonant' | 'syllable' | 'blend' | 'whole';
      stretchTo?: number;
      cut?: Cut;
    };

export interface ClipSpec {
  id: string;
  voice: Voice;
  source: ClipSource;
  /** Временный синтез, который нужно записать вручную (отдельные звуки и слияния). */
  recordable: boolean;
  /** Что звучит — для списка записи и отладки. */
  say: string;
}

/** Подготовленное имя для входящего звонка и караоке-подсветки. */
export interface IncomingCaller {
  contact: Contact;
  wordClipId: string;
  syllables: { text: string; clipId: string; blendClipId?: string; durationMs: number }[];
}

/** Контакты с размеченным именем и готовыми клипами для чтения по слогам. */
export function incomingCallers(pack: Pack): IncomingCaller[] {
  const words = new Map(pack.words.map((word) => [word.text, word]));
  const syllables = new Map(pack.syllables.map((syllable) => [syllable.text, syllable]));

  return pack.contacts.flatMap((contact) => {
    const word = contact.word ? words.get(contact.word) : undefined;
    const incomingMs = word?.incomingMs;
    if (!word || !incomingMs || incomingMs.length !== word.syllables.length) return [];

    const readable = word.syllables.every((text) => syllables.has(text) || word.syllables.length === 1);
    if (!readable) return [];

    return [
      {
        contact,
        wordClipId: clipId.word(word.text),
        syllables: word.syllables.map((text, index) => ({
          text,
          clipId: word.syllables.length === 1 ? clipId.word(word.text) : clipId.syllable(text),
          ...(syllables.get(text)?.blend ? { blendClipId: clipId.blend(text) } : {}),
          durationMs: incomingMs[index]!,
        })),
      },
    ];
  });
}

/** Медленный синтез носителя: модель сама тянет звуки, растягивать приходится меньше. */
const SLOW = 0.5;
const SOUND_SEC = 0.8;
const BLEND_SEC = 1.3;
const PAIR_SEC = 1.4;

export function buildManifest(pack: Pack): ClipSpec[] {
  const clips: ClipSpec[] = [];
  const narrator = pack.narrator;
  const syllableByText = new Map(pack.syllables.map((s) => [s.text, s]));

  for (const [d, text] of Object.entries(pack.digits)) {
    clips.push({ id: clipId.digit(d), voice: narrator, source: { kind: 'tts', text }, recordable: false, say: text });
  }

  for (const l of pack.letters) {
    const say = `${l.char.toLowerCase()}`.repeat(3);
    if (l.kind === 'vowel') {
      clips.push({
        id: clipId.sound(l.char),
        voice: narrator,
        source: { kind: 'carrier', carrier: l.char.toLowerCase(), speed: SLOW, part: 'whole', stretchTo: SOUND_SEC },
        recordable: true,
        say,
      });
    } else if (l.kind === 'continuant' && l.soundFrom) {
      const from = syllableByText.get(l.soundFrom)!;
      clips.push({
        id: clipId.sound(l.char),
        voice: narrator,
        source: {
          kind: 'carrier',
          carrier: from.carrier,
          speed: SLOW,
          part: 'consonant',
          stretchTo: SOUND_SEC,
          cut: from.cut,
        },
        recordable: true,
        say,
      });
    }
  }

  for (const s of pack.syllables) {
    const pair = s.carrier === s.text.toLowerCase();
    if (s.blend) {
      clips.push({
        id: clipId.blend(s.text),
        voice: narrator,
        source: {
          kind: 'carrier',
          carrier: s.carrier,
          speed: SLOW,
          part: pair ? 'whole' : 'blend',
          stretchTo: pair ? PAIR_SEC : BLEND_SEC,
          cut: s.cut,
        },
        recordable: true,
        say: [...s.text.toLowerCase()].map((ch) => ch.repeat(3)).join(''),
      });
    }
    clips.push({
      id: clipId.syllable(s.text),
      voice: narrator,
      source: pair
        ? { kind: 'tts', text: `${s.text.toLowerCase()}!` }
        : { kind: 'carrier', carrier: s.carrier, speed: 1, part: 'syllable', cut: s.cut },
      recordable: false,
      say: s.text.toLowerCase(),
    });
  }

  for (const w of pack.words) {
    const text = w.tts ?? w.text.toLowerCase();
    clips.push({
      id: clipId.word(w.text),
      voice: narrator,
      source: { kind: 'tts', text },
      recordable: false,
      say: text,
    });
  }

  for (const [key, text] of Object.entries(pack.phrases)) {
    clips.push({
      id: clipId.phrase(key),
      voice: narrator,
      source: { kind: 'tts', text },
      recordable: false,
      say: text,
    });
  }

  const characters = new Map(pack.characters.map((c) => [c.id, c]));
  for (const c of pack.contacts) {
    const character = characters.get(c.character)!;
    clips.push({
      id: clipId.phrase(`call-${c.id}`),
      voice: narrator,
      source: { kind: 'tts', text: `Набери номер ${character.nameGenitive}!` },
      recordable: false,
      say: `Набери номер ${character.nameGenitive}!`,
    });
    for (const { id, text } of contactLines(c)) {
      clips.push({ id, voice: character.voice, source: { kind: 'tts', text }, recordable: false, say: text });
    }
  }

  return clips;
}

/** Все реплики контакта с их id. */
export function contactLines(contact: Contact): { id: string; kind: keyof Lines; text: string }[] {
  const { greeting, action, praise, goodbye } = contact.lines;
  const list = (kind: 'greeting' | 'praise' | 'goodbye', texts: string[]) =>
    texts.map((text, i) => ({ id: clipId.line(contact.id, kind, i), kind, text }));
  return [
    ...list('greeting', greeting),
    { id: clipId.line(contact.id, 'action', 0), kind: 'action' as const, text: action.prompt },
    ...list('praise', praise),
    ...list('goodbye', goodbye),
  ];
}
