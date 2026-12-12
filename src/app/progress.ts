// Прогресс по лестницам сложности и выбранный режим; хранится в localStorage. Ребёнку уровни не показываются.

/** Сколько успехов подряд без подсказок нужно, чтобы перейти на следующую ступень. */
export const STREAK_TO_ADVANCE = 3;
const KEY = 'allo.progress.v1';

export interface Ladder {
  step: number;
  streak: number;
}

export type Mode = 'digits' | 'letters';
export type SyllableActivity = 'merged' | 'automatic' | 'hints';
export type SyllableStats = Record<SyllableActivity, number>;

export interface Progress {
  /** Длина номера в режиме «Номер». */
  dialing: Ladder;
  /** Ступень чтения в режиме «Буквы». */
  reading: Ladder;
  /** Ступень входящих звонков «Кто звонит?». */
  incoming: Ladder;
  /** Какой режим открыт на главном экране. */
  mode: Mode;
  syllables: Readonly<Record<string, SyllableStats>>;
}

export const initialProgress: Progress = {
  dialing: { step: 0, streak: 0 },
  reading: { step: 0, streak: 0 },
  incoming: { step: 0, streak: 0 },
  mode: 'digits',
  syllables: {},
};

const count = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0);

function syllableStats(raw: Progress['syllables'] | undefined): Progress['syllables'] {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw)
      .filter(([syllable, stat]) => /^[А-ЯЁ]{1,6}$/.test(syllable) && stat && typeof stat === 'object')
      .map(([syllable, stat]) => [
        syllable,
        { merged: count(stat.merged), automatic: count(stat.automatic), hints: count(stat.hints) },
      ]),
  );
}

function ladder(raw: Partial<Ladder> | undefined): Ladder {
  const int = (v: unknown) => (Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : 0);
  return { step: int(raw?.step), streak: int(raw?.streak) };
}

export function loadProgress(storage?: Pick<Storage, 'getItem'>): Progress {
  try {
    const raw = (storage ?? globalThis.localStorage).getItem(KEY);
    if (!raw) return initialProgress;
    const parsed = JSON.parse(raw) as Partial<Progress>;
    return {
      dialing: ladder(parsed.dialing),
      reading: ladder(parsed.reading),
      incoming: ladder(parsed.incoming),
      mode: parsed.mode === 'letters' ? 'letters' : 'digits',
      syllables: syllableStats(parsed.syllables),
    };
  } catch {
    // Испорченные данные или запрещённое хранилище (приватный режим) — начинаем сначала.
    return initialProgress;
  }
}

export function saveProgress(progress: Progress, storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(progress));
  } catch {
    // Хранилище недоступно — прогресс просто не сохранится.
  }
}

/**
 * Учитывает попытку на лестнице: clean (без ошибок и подсказок) увеличивает серию,
 * после STREAK_TO_ADVANCE подряд — следующая ступень. Ошибка сбрасывает серию, но ступень не понижает.
 */
export function advance(current: Ladder, clean: boolean, stepCount: number): Ladder {
  const { step, streak } = current;
  if (!clean) return { step, streak: 0 };
  if (streak + 1 >= STREAK_TO_ADVANCE && step + 1 < stepCount) return { step: step + 1, streak: 0 };
  return { step, streak: Math.min(streak + 1, STREAK_TO_ADVANCE) };
}

/** Набранный номер в режиме «Номер». */
export function recordDial(progress: Progress, clean: boolean, stepCount: number): Progress {
  return { ...progress, dialing: advance(progress.dialing, clean, stepCount) };
}

/** Выполненное задание в режиме «Буквы». */
export function recordRead(progress: Progress, clean: boolean, stepCount: number): Progress {
  return { ...progress, reading: advance(progress.reading, clean, stepCount) };
}

export function recordIncoming(progress: Progress, clean: boolean): Progress {
  return { ...progress, incoming: advance(progress.incoming, clean, 2) };
}

export function recordSyllable(progress: Progress, syllable: string, activity: SyllableActivity): Progress {
  const stats = progress.syllables[syllable] ?? { merged: 0, automatic: 0, hints: 0 };
  return {
    ...progress,
    syllables: {
      ...progress.syllables,
      [syllable]: { ...stats, [activity]: Math.min(Number.MAX_SAFE_INTEGER, stats[activity] + 1) },
    },
  };
}
