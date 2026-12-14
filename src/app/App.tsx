import { useEffect, useLayoutEffect, useState } from 'react';
import { useAudio } from '../audio';
import { clipId } from '../content';
import { Battery, Character, PhoneFrame } from '../ui';
import { ParentLock } from './parent/ParentLock';
import { ParentPanel } from './parent/ParentPanel';
import { chargeAt, loadSessionStart, saveSessionStart, useSessionCharge } from './parent/session';
import { loadSettings, saveSettings } from './parent/settings';
import { PhoneIcon } from './PhoneIcon';
import { PhoneScreen } from './PhoneScreen';
import { initialProgress } from './progress';
import { useProgress } from './useProgress';

type Power = 'off' | 'on' | 'empty';

export function App() {
  const audio = useAudio();
  const [settings, setSettings] = useState(() => loadSettings());
  const [startedAt, setStartedAt] = useState(loadSessionStart);
  const [power, setPower] = useState<Power>(() =>
    startedAt !== null && settings.minutes !== null && !chargeAt(startedAt, settings.minutes, Date.now())
      ? 'empty'
      : 'off',
  );
  const [adult, setAdult] = useState(false);
  const { progress, updateProgress } = useProgress();
  const charge = useSessionCharge(startedAt, settings.minutes);

  useLayoutEffect(() => audio.setVolume(settings.volume), [audio, settings.volume]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    if (power === 'empty') void audio.play(clipId.phrase('battery-empty'), { channel: 'voice' });
  }, [audio, power]);

  const turnOn = (newSession = false) => {
    const now = Date.now();
    const start = newSession ? now : (startedAt ?? now);
    setStartedAt(start);
    saveSessionStart(start);
    setAdult(false);
    if (settings.minutes !== null && !chargeAt(start, settings.minutes, now)) {
      setPower('empty');
      return;
    }
    // Сначала меняем экран, звук догонит: ребёнок не должен ждать.
    setPower('on');
    // Разблокировка звука обязана идти из обработчика жеста (iOS). Если не вышло — повторится при следующем касании.
    void audio.unlock().then((ok) => {
      if (ok) void audio.play('fx:chime', { channel: 'fx' });
    });
  };

  if (adult) {
    return (
      <ParentPanel
        settings={settings}
        progress={progress}
        onSettings={setSettings}
        onClose={() => {
          if (power === 'on' && charge === 0) setPower('empty');
          setAdult(false);
        }}
        onReset={() => updateProgress(initialProgress)}
        onNewSession={() => turnOn(true)}
      />
    );
  }

  return (
    <>
      {power === 'off' ? (
        <main className="screen screen--off">
          <div className="logo" aria-hidden="true">
            Алло!
          </div>
          <div aria-hidden="true">
            <Character species="bear" mood="waving" size="min(99vw, 52dvh, 465px)" />
          </div>
          {/* Подпись — для взрослого; ребёнку достаточно большой зелёной кнопки. */}
          <button type="button" className="power-button" onPointerDown={() => turnOn()} aria-label="Включить телефон">
            <PhoneIcon />
            Включить телефон
          </button>
        </main>
      ) : power === 'empty' ? (
        <main className="phone">
          <PhoneFrame>
            <div className="empty-battery" role="img" aria-label="Телефон разрядился">
              <Battery level={0} />
            </div>
          </PhoneFrame>
        </main>
      ) : (
        <main className="phone" data-testid="phone-on">
          <PhoneScreen
            settings={settings}
            progress={progress}
            updateProgress={updateProgress}
            battery={charge}
            onSessionEnd={() => setPower('empty')}
          />
        </main>
      )}
      <ParentLock
        onUnlock={() => {
          audio.stopAll();
          setAdult(true);
        }}
      />
    </>
  );
}
