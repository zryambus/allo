// Разбивка синтезированного слова на звуки по спектру (кадры 10 мс, окно ~23 мс):
//   noise  — шипящие и свистящие (с, ш, з, ж, ф, х): большая доля энергии выше 3 кГц;
//   nasal  — сонорные (м, н, в, з в начале): энергия сосредоточена ниже 400 Гц;
//   vowel  — остальное громкое;
//   silence — тише пика на 40 dB и больше.
// Грубо, но для тянущейся согласной + гласной в начале слова хватает; ошибки ловит проверка
// длительностей в audio-build, а для трудных слов (л, и) в паке задаются ручные границы.
import { execFileSync } from 'node:child_process';

export const RATE = 22050;
const HOP = RATE / 100; // 10 мс
const N = 512;

export function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], {
    maxBuffer: 1e8,
  });
  return new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const a = i + k;
        const b = a + len / 2;
        const vr = re[b] * wr - im[b] * wi;
        const vi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - vr;
        im[b] = im[a] - vi;
        re[a] += vr;
        im[a] += vi;
      }
    }
  }
}

function features(samples) {
  const frames = [];
  const window = Float64Array.from({ length: N }, (_, j) => 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N));
  for (let i = 0; i + N <= samples.length; i += HOP) {
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = (samples[Math.round(i) + j] / 32768) * window[j];
    fft(re, im);
    let low = 0;
    let mid = 0;
    let high = 0;
    for (let k = 1; k < N / 2; k++) {
      const f = (k * RATE) / N;
      const p = re[k] ** 2 + im[k] ** 2;
      if (f < 400) low += p;
      else if (f < 3000) mid += p;
      else high += p;
    }
    const total = low + mid + high + 1e-12;
    frames.push({
      db: 10 * Math.log10(total),
      lowMid: 10 * Math.log10((low + 1e-12) / (mid + 1e-12)),
      high: 10 * Math.log10((high + 1e-12) / total),
    });
  }
  return frames;
}

/** Возвращает непрерывные участки [{kind, start, end}] в секундах. */
export function segment(samples) {
  const frames = features(samples);
  const peak = Math.max(...frames.map((f) => f.db));
  const kinds = frames.map((f) =>
    f.db < peak - 40 ? 'silence' : f.high > -8 ? 'noise' : f.lowMid > 15 ? 'nasal' : 'vowel',
  );
  // Сглаживание: самый частый вид в окне из 5 кадров.
  const smooth = kinds.map((_, k) => {
    const count = {};
    for (let j = Math.max(0, k - 2); j <= Math.min(kinds.length - 1, k + 2); j++)
      count[kinds[j]] = (count[kinds[j]] ?? 0) + 1;
    return Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] === kinds[k] ? -1 : 1))[0][0];
  });
  const runs = [];
  for (let k = 0; k < smooth.length; k++) {
    const last = runs.at(-1);
    if (last && last.kind === smooth[k]) last.n++;
    else runs.push({ kind: smooth[k], from: k, n: 1 });
  }
  // Короткие (<50 мс) участки — переходы между звуками: вливаются в предыдущий звук,
  // а в начале речи (после тишины) — в следующий.
  const merged = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const prev = merged.at(-1);
    const next = runs[i + 1];
    if (r.kind !== 'silence' && r.n < 5 && (!prev || prev.kind === 'silence') && next && next.kind !== 'silence') {
      next.from = r.from;
      next.n += r.n;
    } else if (prev && (prev.kind === r.kind || (r.n < 5 && r.kind !== 'silence' && prev.kind !== 'silence'))) {
      prev.n += r.n;
    } else merged.push({ ...r });
  }
  // Время кадра — его центр.
  const t = (k) => Math.max(0, (k * HOP + N / 2) / RATE - 0.005);
  return merged.map((r) => ({ kind: r.kind, start: +t(r.from).toFixed(3), end: +t(r.from + r.n).toFixed(3) }));
}
