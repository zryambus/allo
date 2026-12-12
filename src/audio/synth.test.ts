import { describe, expect, it } from 'vitest';
import { RINGBACK, SYNTH_CLIPS, chime, dtmf, dtmfFreqs, ringback, wrong } from './synth';

const SR = 16000;

/** Мощность частоты в сигнале (алгоритм Гёрцеля). */
function power(data: Float32Array, freq: number, sampleRate: number) {
  const k = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(k);
  let s1 = 0;
  let s2 = 0;
  for (const x of data) {
    const s0 = x + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

describe('DTMF', () => {
  it.each([
    ['1', 697, 1209],
    ['5', 770, 1336],
    ['9', 852, 1477],
    ['0', 941, 1336],
  ])('клавиша %s = %i + %i Гц', (key, low, high) => {
    expect(dtmfFreqs(key)).toEqual([low, high]);
    const { data } = dtmf(SR, key);
    const other = power(data, 1000, SR);
    expect(power(data, low, SR)).toBeGreaterThan(other * 100);
    expect(power(data, high, SR)).toBeGreaterThan(other * 100);
  });

  it('неизвестная клавиша — ошибка', () => {
    expect(() => dtmfFreqs('A')).toThrow();
  });
});

describe('звуки', () => {
  it('гудки: 425 Гц, 0,8 с тон и 3,2 с тишина в одном цикле', () => {
    const { data } = ringback(SR);
    expect(data.length).toBe((RINGBACK.on + RINGBACK.off) * SR);
    const tone = data.subarray(0, RINGBACK.on * SR);
    expect(power(tone, 425, SR)).toBeGreaterThan(power(tone, 600, SR) * 100);
    expect(data.subarray(RINGBACK.on * SR + 10).every((x) => x === 0)).toBe(true);
  });

  it('без щелчков: все звуки начинаются и заканчиваются около нуля', () => {
    for (const s of [dtmf(SR, '3'), ringback(SR), wrong(SR), chime(SR)]) {
      expect(Math.abs(s.data[0]!)).toBeLessThan(0.01);
      expect(Math.abs(s.data.at(-1)!)).toBeLessThan(0.01);
    }
  });

  it('не перегружены (|x| ≤ 1)', () => {
    for (const make of Object.values(SYNTH_CLIPS)) {
      const { data } = make(SR);
      expect(Math.max(...data.map(Math.abs))).toBeLessThanOrEqual(1);
    }
  });
});
