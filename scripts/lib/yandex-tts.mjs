// Синтез речи через Yandex SpeechKit API v3 (REST). Возвращает mp3 (Buffer).
const ENDPOINT = 'https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis';

export async function synth(text, { voice = 'masha', role = 'friendly', speed, unsafeMode } = {}) {
  const key = process.env.YANDEX_SPEECH_KIT_API_KEY;
  if (!key) throw new Error('YANDEX_SPEECH_KIT_API_KEY is not set (.env)');
  const hints = [{ voice }];
  if (role) hints.push({ role });
  if (speed) hints.push({ speed });
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Api-Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      hints,
      outputAudioSpec: { containerAudio: { containerAudioType: 'MP3' } },
      ...(unsafeMode ? { unsafeMode: true } : {}),
    }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${body.slice(0, 300)}`);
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
