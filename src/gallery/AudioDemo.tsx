import { useState } from 'react';
import { useAudio, type PlayResult, type SequenceItem } from '../audio';
import { Keypad } from '../ui';

// Ручная проверка аудиодвижка на телефоне: задержка касание → звук, прерывание, гудки, громкость.
const SEQUENCE: SequenceItem[] = ['dtmf:1', 'dtmf:2', 'dtmf:3', { pause: 300 }, 'fx:chime'];

export function AudioDemo() {
  const audio = useAudio();
  const [log, setLog] = useState('—');
  const [step, setStep] = useState<number | null>(null);
  const [loop, setLoop] = useState<string | null>(null);
  const [volume, setVolume] = useState(audio.getVolume());

  const report = (what: string) => (result: PlayResult) => setLog(`${what}: ${result}`);

  const toggleLoop = (id: string) => {
    if (loop === id) {
      audio.stop('loop');
      setLoop(null);
      return;
    }
    setLoop(id);
    void audio.loop(id).then((r) => {
      setLoop((current) => (current === id ? null : current));
      setLog(`${id}: ${r}`);
    });
  };

  return (
    <div className="g-audio">
      <p className="g-note">
        Состояние: {audio.state}. Последний результат: {log}
      </p>
      <Keypad onKey={(k) => void audio.dtmf(k).then(report(`dtmf:${k}`))} />
      <div className="g-buttons">
        <DemoButton
          label={step === null ? 'Последовательность' : `Шаг ${step}`}
          onPress={() =>
            void audio.playSequence(SEQUENCE, { gapMs: 120, onStep: setStep }).then((r) => {
              setStep(null);
              report('sequence')(r);
            })
          }
        />
        <DemoButton
          label={loop === 'loop:ringback' ? 'Стоп гудки' : 'Гудки'}
          onPress={() => toggleLoop('loop:ringback')}
        />
        <DemoButton
          label={loop === 'loop:ringtone' ? 'Стоп звонок' : 'Звонок'}
          onPress={() => toggleLoop('loop:ringtone')}
        />
        <DemoButton
          label="Не та"
          onPress={() => void audio.play('fx:wrong', { channel: 'fx' }).then(report('wrong'))}
        />
        <DemoButton
          label="Награда"
          onPress={() => void audio.play('fx:chime', { channel: 'fx' }).then(report('chime'))}
        />
        <DemoButton label="Нет файла" onPress={() => void audio.play('nonexistent').then(report('nonexistent'))} />
        <DemoButton label="Стоп всё" onPress={() => audio.stopAll()} />
      </div>
      <label className="g-volume">
        Громкость {Math.round(volume * 100)}%
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => {
            const v = Number(e.target.value);
            audio.setVolume(v);
            setVolume(v);
          }}
        />
      </label>
    </div>
  );
}

function DemoButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button type="button" className="g-button" onPointerDown={onPress}>
      {label}
    </button>
  );
}
