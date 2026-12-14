import { Character, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { PhoneFrame } from '../phone/PhoneFrame';
import { usePress } from '../usePress';
import styles from './screens.module.css';

export interface IncomingCallScreenProps {
  species: Species;
  /** Имя звонящего по слогам: ['МА', 'МА'] или ['КОТ']. */
  syllables: readonly string[];
  /** Слог, который сейчас читает голос (караоке-подсветка); null — ни один. */
  activeSyllable?: number | null;
  /** Персонаж открыт (после ответа) или скрыт силуэтом («кто же это?»). */
  revealed?: boolean;
  battery?: number;
  onAccept?: () => void;
  onDecline?: () => void;
  onSyllable?: (index: number) => void;
}

/** «Кто звонит?» — имя буквами, картинка скрыта, большая зелёная трубка. */
export function IncomingCallScreen({
  species,
  syllables,
  activeSyllable = null,
  revealed = false,
  battery,
  onAccept,
  onDecline,
  onSyllable,
}: IncomingCallScreenProps) {
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        <Character species={species} hidden={!revealed} size="min(100cqw, 48cqh)" />
        <div className={styles.word} data-testid="incoming-syllables">
          {syllables.map((s, i) => (
            <span key={i} className={styles.wordPart}>
              {i > 0 && (
                <span className={styles.hyphen} aria-hidden="true">
                  -
                </span>
              )}
              <Syllable text={s} active={i === activeSyllable} onPress={onSyllable ? () => onSyllable(i) : undefined} />
            </span>
          ))}
        </div>
      </div>
      <div className={styles.callActions}>
        <CallButton variant="accept" label="Ответить" size="large" attention={!revealed} onPress={onAccept} />
        {onDecline && <CallButton variant="hangup" label="Отклонить" size="large" onPress={onDecline} />}
      </div>
    </PhoneFrame>
  );
}

function Syllable({ text, active, onPress }: { text: string; active: boolean; onPress?: () => void }) {
  const { handlers } = usePress(onPress);
  const props = { className: styles.syllable, 'data-active': active || undefined };
  return onPress ? (
    <button type="button" {...props} {...handlers}>
      {text}
    </button>
  ) : (
    <span {...props}>{text}</span>
  );
}
