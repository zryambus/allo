// Разбивка синтезированного слова на звуки по энергии и числу пересечений нуля.
// Грубо, но для тянущихся согласных + гласной достаточно:
//   noise  — шипящие/свистящие (с, ш, з, ж, ф, х): очень много пересечений нуля;
//   nasal  — м, н (и похожие сонорные): громко, мало пересечений нуля;
//   vowel  — остальное громкое.
import { execFileSync } from 'node:child_process';

export const RATE = 22050;
const FRAME = Math.round(RATE / 100); // 10 мс

export function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], {
    maxBuffer: 1e8,
  });
  return new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
}

function classify(db, zc) {
  if (db < -38) return 'silence';
  if (zc > 60) return 'noise';
  if (zc <= 8) return 'nasal';
  return 'vowel';
}

/** Возвращает непрерывные участки [{kind, start, end}] в секундах; короткие (<30 мс) вливаются в соседей. */
export function segment(samples) {
  const frames = [];
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) {
    let e = 0;
    let zc = 0;
    for (let j = i; j < i + FRAME; j++) {
      e += samples[j] * samples[j];
      if (j > i && samples[j] >= 0 !== samples[j - 1] >= 0) zc++;
    }
    const db = 10 * Math.log10(e / FRAME / 32768 / 32768 + 1e-12);
    frames.push(classify(db, zc));
  }
  let runs = [];
  for (let k = 0; k < frames.length; k++) {
    const last = runs.at(-1);
    if (last && last.kind === frames[k]) last.n++;
    else runs.push({ kind: frames[k], from: k, n: 1 });
  }
  // Сливаем короткие участки с предыдущим.
  const merged = [];
  for (const r of runs) {
    const prev = merged.at(-1);
    if (prev && (r.n < 3 || prev.kind === r.kind)) prev.n += r.n;
    else merged.push({ ...r });
  }
  return merged.map((r) => ({ kind: r.kind, start: r.from / 100, end: (r.from + r.n) / 100 }));
}

/** Первая согласная и следующая за ней гласная в слове. */
export function firstConsonantVowel(segs) {
  const voiced = segs.filter((s) => s.kind !== 'silence');
  const c = voiced.find((s) => s.kind === 'noise' || s.kind === 'nasal');
  const v = c && voiced.find((s) => s.start >= c.end && s.kind === 'vowel');
  if (!c || !v) throw new Error('не нашёл согласную и гласную: ' + JSON.stringify(segs));
  return { consonant: c, vowel: v };
}
