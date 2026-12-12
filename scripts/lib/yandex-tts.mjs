// Синтез речи через Yandex SpeechKit API v3 (REST). Возвращает mp3 (Buffer).
const ENDPOINT = 'https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis';

/**
 * @param {string} text — текст; ударение — «+» перед гласной.
 * @param {{ voice?: string, role?: string, speed?: number, pitchShift?: number }} [options]
 */
export async function synth(text, { voice = 'masha', role = 'friendly', speed, pitchShift } = {}) {
  const key = process.env.YANDEX_SPEECH_KIT_API_KEY;
  if (!key) throw new Error('YANDEX_SPEECH_KIT_API_KEY не задан (.env или .env.local)');
  const hints = [{ voice }];
  if (role) hints.push({ role });
  if (speed) hints.push({ speed });
  if (pitchShift) hints.push({ pitchShift });
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Api-Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, hints, outputAudioSpec: { containerAudio: { containerAudioType: 'MP3' } } }),
    });
    const body = await res.text();
    if (res.ok) {
      // Ответ — поток JSON-объектов (по одному на строку), каждый с куском аудио в base64.
      const chunks = body
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l))
        .map((o) => o.result?.audioChunk?.data)
        .filter(Boolean)
        .map((b64) => Buffer.from(b64, 'base64'));
      return Buffer.concat(chunks);
    }
    // Перегрузка или сбой сервиса — повторяем с паузой; ошибки запроса — сразу наружу.
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      continue;
    }
    throw new Error(`SpeechKit ${res.status}: ${body.slice(0, 300)}`);
  }
}
