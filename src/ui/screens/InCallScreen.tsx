import type { ReactNode } from 'react';
import { Character, type Mood, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { PhoneFrame } from '../phone/PhoneFrame';
import { usePress } from '../usePress';
import styles from './screens.module.css';

export interface InCallScreenProps {
  species: Species;
  name: string;
  mood?: Mood;
  battery?: number;
  /** Место для простого действия во время разговора (например, кнопка «помаши мне»). */
  action?: ReactNode;
  /** Персонажа можно «погладить» — нажать на него (действие в разговоре). */
  onCharacterPress?: () => void;
  onHangUp?: () => void;
}

/** Разговор: крупный персонаж, под ним действие, внизу красная трубка. */
export function InCallScreen({
  species,
  name,
  mood = 'talking',
  battery,
  action,
  onCharacterPress,
  onHangUp,
}: InCallScreenProps) {
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        {onCharacterPress ? (
          <PressableCharacter species={species} mood={mood} name={name} onPress={onCharacterPress} />
        ) : (
          <Character species={species} mood={mood} size="min(108cqw, 56cqh)" />
        )}
        {action && <div className={styles.action}>{action}</div>}
      </div>
      <div className={styles.callActions}>
        <CallButton variant="hangup" label={`Положить трубку, ${name}`} onPress={onHangUp} />
      </div>
    </PhoneFrame>
  );
}

function PressableCharacter({
  species,
  mood,
  name,
  onPress,
}: {
  species: Species;
  mood: Mood;
  name: string;
  onPress: () => void;
}) {
  const { pressed, handlers } = usePress(onPress);
  return (
    <button
      type="button"
      className={styles.characterButton}
      data-pressed={pressed || undefined}
      aria-label={`Нажать на ${name}`}
      {...handlers}
    >
      <Character species={species} mood={mood} size="min(108cqw, 56cqh)" />
    </button>
  );
}
