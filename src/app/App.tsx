import { useState } from 'react';
import { useAudio } from '../audio';
import { PhoneIcon } from './PhoneIcon';

type Power = 'off' | 'on';

export function App() {
  const [power, setPower] = useState<Power>('off');
  const audio = useAudio();

  const turnOn = () => {
    // Сначала меняем экран, звук догонит: ребёнок не должен ждать.
    setPower('on');
    // Разблокировка звука обязана идти из обработчика жеста (iOS). Если не вышло — повторится при следующем касании.
    void audio.unlock().then((ok) => {
      if (ok) void audio.play('fx:chime', { channel: 'fx' });
    });
  };

  if (power === 'off') {
    return (
      <main className="screen screen--off">
        {/* Подпись — для взрослого; ребёнку достаточно большой зелёной кнопки. */}
        <button type="button" className="power-button" onPointerDown={turnOn} aria-label="Включить телефон">
          <PhoneIcon />
        </button>
        <p className="hint">Включить телефон</p>
      </main>
    );
  }

  return (
    <main className="screen screen--on" data-testid="phone-on">
      <PhoneIcon className="phone-on-icon" />
      <p className="hint">Телефон включён</p>
    </main>
  );
}
