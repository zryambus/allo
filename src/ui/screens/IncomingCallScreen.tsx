import { Character, type Species } from '../character/Character';
import { CallButton } from '../phone/CallButton';
import { PhoneFrame } from '../phone/PhoneFrame';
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
  onSyllable,
}: IncomingCallScreenProps) {
  return (
    <PhoneFrame battery={battery} tone="call">
      <div className={styles.callBody}>
        <Character species={species} hidden={!revealed} size="min(48vw, 220px)" />
        <div className={styles.word} aria-label={syllables.join('')}>
          {syllables.map((s, i) => (
            <span key={i} className={styles.wordPart}>
              {i > 0 && (
                <span className={styles.hyphen} aria-hidden="true">
                  -
                </span>
              )}
              <button
                type="button"
                className={styles.syllable}
                data-active={i === activeSyllable || undefined}
                aria-hidden="true"
                tabIndex={-1}
                onPointerDown={onSyllable ? () => onSyllable(i) : undefined}
              >
                {s}
              </button>
            </span>
          ))}
        </div>
      </div>
      <div className={styles.callActions}>
        <CallButton variant="accept" label="Ответить" size="large" attention={!revealed} onPress={onAccept} />
      </div>
    </PhoneFrame>
  );
}
