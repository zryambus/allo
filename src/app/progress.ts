// Прогресс по лестницам сложности, хранится в localStorage. Ребёнку уровни не показываются.

/** Сколько звонков подряд без подсказок нужно, чтобы перейти на следующую ступень. */
export const STREAK_TO_ADVANCE = 3;
const KEY = 'allo.progress.v1';

export interface Progress {
  dialing: { step: number; streak: number };
}

export const initialProgress: Progress = { dialing: { step: 0, streak: 0 } };

export function loadProgress(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Progress {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return initialProgress;
    const parsed = JSON.parse(raw) as Partial<Progress>;
    const step = Number(parsed.dialing?.step);
    const streak = Number(parsed.dialing?.streak);
    return {
      dialing: {
        step: Number.isInteger(step) && step >= 0 ? step : 0,
        streak: Number.isInteger(streak) && streak >= 0 ? streak : 0,
      },
    };
  } catch {
    // Испорченные данные или запрещённое хранилище (приватный режим) — начинаем сначала.
    return initialProgress;
  }
}

export function saveProgress(
  progress: Progress,
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
) {
  try {
    storage?.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Хранилище недоступно — прогресс просто не сохранится.
  }
}

/**
 * Учитывает набранный номер: clean (без ошибок и подсказок после паузы) увеличивает серию,
 * после STREAK_TO_ADVANCE подряд — следующая ступень. Ошибка сбрасывает серию, но ступень не понижает.
 */
export function recordDial(progress: Progress, clean: boolean, stepCount: number): Progress {
  const { step, streak } = progress.dialing;
  if (!clean) return { ...progress, dialing: { step, streak: 0 } };
  if (streak + 1 >= STREAK_TO_ADVANCE && step + 1 < stepCount) {
    return { ...progress, dialing: { step: step + 1, streak: 0 } };
  }
  return { ...progress, dialing: { step, streak: Math.min(streak + 1, STREAK_TO_ADVANCE) } };
}
