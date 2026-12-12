import { Character, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { PhoneFrame } from '../phone/PhoneFrame';
import styles from './screens.module.css';

export interface OutgoingCallScreenProps {
  species: Species;
  name: string;
  /** Набранный номер или слово — показывается под персонажем. */
  caption?: string;
  battery?: number;
  onHangUp?: () => void;
}

/** Гудки: персонаж ждёт в «волнах» звонка. Сами гудки — звук (аудиодвижок). */
export function OutgoingCallScreen({ species, name, caption, battery, onHangUp }: OutgoingCallScreenProps) {
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        <div className={styles.rings}>
          <span className={styles.ring} />
          <span className={styles.ring} />
          <span className={styles.ring} />
          <Character species={species} size="min(52vw, 240px)" />
        </div>
        {caption && <p className={styles.caption}>{caption}</p>}
        <Dots />
      </div>
      <div className={styles.callActions}>
        <CallButton variant="hangup" label={`Положить трубку, ${name}`} onPress={onHangUp} />
      </div>
    </PhoneFrame>
  );
}

function Dots() {
  return (
    <div className={styles.dots} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
