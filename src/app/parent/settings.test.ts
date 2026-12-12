import { describe, expect, it } from 'vitest';
import { loadProgress, recordSyllable } from '../progress';
import { chargeAt } from './session';
import { defaultSettings, loadSettings } from './settings';

const storage = (value: unknown) => ({ getItem: () => JSON.stringify(value) });

describe('настройки взрослой зоны', () => {
  it('восстанавливает действующие настройки и допускает только доступные ступени', () => {
    expect(loadSettings(storage({ digits: false, letters: true, volume: 0.25, minutes: 10, readingStep: 2 }))).toEqual({
      ...defaultSettings,
      digits: false,
      volume: 0.25,
      minutes: 10,
      readingStep: 2,
    });
    expect(loadSettings(storage({ digits: false, letters: false, dialingStep: 999, minutes: 1 }))).toEqual({
      ...defaultSettings,
      letters: false,
    });
  });

  it('показывает долю оставшегося времени, включая прошедшее в фоне', () => {
    const start = 10_000;
    expect(chargeAt(start, 5, start - 1000)).toBe(1);
    expect(chargeAt(start, 5, start + 75_000)).toBe(0.75);
    expect(chargeAt(start, 5, start + 300_000)).toBe(0);
    expect(chargeAt(start, 5, start + 302_000)).toBe(0);
  });

  it('добавляет статистику к старому сохранению и сохраняет раздельные счётчики', () => {
    const old = loadProgress(storage({ dialing: { step: 1, streak: 2 }, mode: 'letters' }));
    expect(old.dialing).toEqual({ step: 1, streak: 2 });
    expect(old.syllables).toEqual({});
    const afterHint = recordSyllable(old, 'МА', 'hints');
    const afterMerge = recordSyllable(afterHint, 'МА', 'merged');
    const afterAuto = recordSyllable(afterMerge, 'СА', 'automatic');
    expect(loadProgress(storage(afterAuto)).syllables).toEqual({
      МА: { merged: 1, automatic: 0, hints: 1 },
      СА: { merged: 0, automatic: 1, hints: 0 },
    });
  });
});
