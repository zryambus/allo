// Обработка аудио через ffmpeg: вырезание, растягивание без изменения высоты, нормализация.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function duration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(stdout);
}

/**
 * Вырезает участок [start, end] (с) и, если задано, растягивает до target секунд фильтром rubberband.
 * rubberband при сильном замедлении отдаёт чуть иную длину — второй проход поправляет темп по факту.
 */
export async function cutStretch(input, { start, end }, target, out) {
  const trim = `atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS`;
  const len = end - start;
  if (!target || target <= len) {
    await run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', trim, '-ac', '1', out]);
    return out;
  }
  let tempo = len / target;
  for (let pass = 0; pass < 2; pass++) {
    const fx = `rubberband=tempo=${tempo.toFixed(4)}:transients=smooth:window=long`;
    await run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', `${trim},${fx}`, '-ac', '1', out]);
    tempo *= (await duration(out)) / target;
  }
  return out;
}

const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02';

/**
 * Готовит клип для игры: обрезает тишину по краям, выравнивает громкость
 * (средняя −20 dB, пики не выше −1 dB), мягкие края, mp3 моно 24 кГц.
 */
export async function normalize(input, out) {
  const base = `${TRIM},areverse,${TRIM},areverse`;
  const { stderr } = await run('ffmpeg', [
    '-hide_banner',
    '-i',
    input,
    '-af',
    `${base},volumedetect`,
    '-f',
    'null',
    '-',
  ]);
  const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(stderr)?.[1] ?? -20);
  const max = Number(/max_volume: (-?[\d.]+) dB/.exec(stderr)?.[1] ?? -1);
  const gain = Math.min(-20 - mean, -1 - max);
  const fades = 'afade=t=in:d=0.005,areverse,afade=t=in:d=0.02,areverse';
  await run('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    input,
    '-af',
    `${base},volume=${gain.toFixed(2)}dB,${fades}`,
    '-ac',
    '1',
    '-ar',
    '24000',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '48k',
    out,
  ]);
  return out;
}
