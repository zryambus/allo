import { Character, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { HandsetIcon } from '../phone/HandsetIcon';
import { PhoneFrame } from '../phone/PhoneFrame';
import styles from './screens.module.css';

export type OutgoingCallScreenProps = {
  battery?: number;
  onHangUp?: () => void;
} & ({ species: Species; name: string; caption?: string } | { number: string; answered: boolean });

export function OutgoingCallScreen(props: OutgoingCallScreenProps) {
  const { battery, onHangUp } = props;
  const unknown = 'number' in props;
  const caption = unknown ? props.number : props.caption;
  const answered = unknown && props.answered;
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        <div className={styles.rings}>
          {!answered && (
            <>
              <span className={styles.ring} />
              <span className={styles.ring} />
              <span className={styles.ring} />
            </>
          )}
          {unknown ? (
            <div
              className={styles.unknown}
              role="img"
              aria-label={answered ? 'Абонент не найден' : 'Неизвестный номер'}
            >
              <HandsetIcon />
              <span aria-hidden="true">?</span>
            </div>
          ) : (
            <Character species={props.species} size="min(100cqw, 48cqh)" />
          )}
        </div>
        {caption && <p className={styles.caption}>{caption}</p>}
        <Dots speaking={answered} />
      </div>
      <div className={styles.callActions}>
        <CallButton
          variant="hangup"
          label={unknown ? 'Положить трубку' : `Положить трубку, ${props.name}`}
          onPress={onHangUp}
        />
      </div>
    </PhoneFrame>
  );
}

function Dots({ speaking }: { speaking: boolean }) {
  return (
    <div className={styles.dots} data-speaking={speaking || undefined} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
