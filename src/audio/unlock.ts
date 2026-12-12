// Мобильные браузеры (особенно iOS) разрешают звук только после жеста пользователя.
// unlockAudio() вызывается из обработчика нажатия на кнопку «Включить телефон».
// Полноценный аудиодвижок — этап 1 (src/audio), он должен использовать этот же AudioContext.
let ctx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

export async function unlockAudio(): Promise<void> {
  const audio = getAudioContext();
  if (audio.state !== 'running') await audio.resume();
  // Короткий приятный сигнал «телефон включился» — заодно проверка, что звук работает.
  const now = audio.currentTime;
  for (const [i, freq] of [523.25, 783.99].entries()) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    const t = now + i * 0.12;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }
}
