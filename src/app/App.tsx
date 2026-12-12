import { useState } from 'react';
import { unlockAudio } from '../audio/unlock';
import { PhoneIcon } from './PhoneIcon';

type Power = 'off' | 'on';

export function App() {
  const [power, setPower] = useState<Power>('off');

  const turnOn = () => {
    // Сначала меняем экран, звук догонит: ребёнок не должен ждать.
    setPower('on');
    void unlockAudio().catch(() => {
      /* без звука игра всё равно открывается; аудиодвижок повторит попытку при следующем касании */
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
