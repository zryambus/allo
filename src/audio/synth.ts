// Синтез телефонных звуков в виде готовых сэмплов (чистые функции, без Web Audio).
// Движок превращает их в AudioBuffer и кэширует: так они играют с той же задержкой, что и клипы,
// а гудки и рингтон зацикливаются без таймеров.

export interface Samples {
  sampleRate: number;
  data: Float32Array<ArrayBuffer>;
}

interface ToneSpec {
  /** Частоты, звучащие одновременно (Гц). */
  freqs: readonly number[];
  /** Длительность в секундах. */
  duration: number;
  /** Амплитуда каждой частоты. */
  gain?: number;
  /** Плавное нарастание и затухание (с), чтобы не было щелчков. */
  fade?: number;
  /** Частота в конце (плавный сдвиг первой частоты) — для мягкого «буп». */
  glideTo?: number;
}

/** Склеивает тоны и паузы ({ silence: секунды }) в один буфер. */
export function render(sampleRate: number, parts: readonly (ToneSpec | { silence: number })[]): Samples {
  const total = parts.reduce((sum, p) => sum + ('silence' in p ? p.silence : p.duration), 0);
  const data = new Float32Array(Math.round(total * sampleRate));
  let offset = 0;
  for (const part of parts) {
    if ('silence' in part) {
      offset += Math.round(part.silence * sampleRate);
      continue;
    }
    const { freqs, duration, gain = 0.25, fade = 0.01, glideTo } = part;
    const n = Math.round(duration * sampleRate);
    const fadeN = Math.max(1, Math.round(fade * sampleRate));
    const phases = freqs.map(() => 0);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / fadeN, (n - 1 - i) / fadeN);
      let v = 0;
      freqs.forEach((f, k) => {
        const freq = k === 0 && glideTo !== undefined ? f + ((glideTo - f) * i) / n : f;
        phases[k]! += (2 * Math.PI * freq) / sampleRate;
        v += Math.sin(phases[k]!);
      });
      data[offset + i] = v * gain * env;
    }
    offset += n;
  }
  return { sampleRate, data };
}

// Настоящие частоты DTMF: строка + столбец клавиатуры.
const DTMF_ROWS = [697, 770, 852, 941] as const;
const DTMF_COLS = [1209, 1336, 1477] as const;
const DTMF_KEYS = ['123', '456', '789', '*0#'];

export function dtmfFreqs(key: string): [number, number] {
  const row = DTMF_KEYS.findIndex((r) => r.includes(key));
  if (row < 0 || key.length !== 1) throw new Error(`DTMF: нет клавиши «${key}»`);
  return [DTMF_ROWS[row]!, DTMF_COLS[DTMF_KEYS[row]!.indexOf(key)]!];
}

export function dtmf(sampleRate: number, key: string, duration = 0.16): Samples {
  return render(sampleRate, [{ freqs: dtmfFreqs(key), duration, gain: 0.2 }]);
}

/** Длинные гудки, как в российской телефонной сети: 425 Гц, 0,8 с тон / 3,2 с пауза. Один цикл. */
export const RINGBACK = { freq: 425, on: 0.8, off: 3.2 } as const;
export function ringback(sampleRate: number): Samples {
  return render(sampleRate, [
    { freqs: [RINGBACK.freq], duration: RINGBACK.on, gain: 0.3, fade: 0.015 },
    { silence: RINGBACK.off },
  ]);
}

/** Свой весёлый рингтон входящего звонка: арпеджио дважды и пауза. Один цикл. */
export function ringtone(sampleRate: number): Samples {
  const note = (f: number) => ({ freqs: [f, f * 2], duration: 0.11, gain: 0.16, fade: 0.008 });
  const phrase = [note(1046.5), note(1318.5), note(1568), note(1318.5)];
  return render(sampleRate, [...phrase, { silence: 0.08 }, ...phrase, { silence: 1.1 }]);
}

/** «Не та клавиша»: мягкий низкий «буп» — без упрёка. */
export function wrong(sampleRate: number): Samples {
  return render(sampleRate, [{ freqs: [260], glideTo: 200, duration: 0.18, gain: 0.22, fade: 0.03 }]);
}

/** «Телефон включился» / маленькая награда: две ноты вверх. */
export function chime(sampleRate: number): Samples {
  return render(sampleRate, [
    { freqs: [523.25], duration: 0.12, gain: 0.25, fade: 0.01 },
    { freqs: [783.99], duration: 0.26, gain: 0.25, fade: 0.02 },
  ]);
}

/** Синтезированные клипы по id. Их можно проигрывать так же, как файлы. */
export const SYNTH_CLIPS: Record<string, (sampleRate: number) => Samples> = {
  ...Object.fromEntries('0123456789*#'.split('').map((k) => [`dtmf:${k}`, (sr: number) => dtmf(sr, k)])),
  'loop:ringback': ringback,
  'loop:ringtone': ringtone,
  'fx:wrong': wrong,
  'fx:chime': chime,
};
