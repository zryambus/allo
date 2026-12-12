import type { ReactNode } from 'react';
import { Character, type Mood, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { PhoneFrame } from '../phone/PhoneFrame';
import styles from './screens.module.css';

export interface InCallScreenProps {
  species: Species;
  name: string;
  mood?: Mood;
  battery?: number;
  /** Место для простого действия во время разговора (например, кнопка «помаши мне»). */
  action?: ReactNode;
  onHangUp?: () => void;
}

/** Разговор: крупный персонаж, под ним действие, внизу красная трубка. */
export function InCallScreen({ species, name, mood = 'talking', battery, action, onHangUp }: InCallScreenProps) {
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        <Character species={species} mood={mood} size="min(68vw, 300px)" />
        {action && <div className={styles.action}>{action}</div>}
      </div>
      <div className={styles.callActions}>
        <CallButton variant="hangup" label={`Положить трубку, ${name}`} onPress={onHangUp} />
      </div>
    </PhoneFrame>
  );
}
