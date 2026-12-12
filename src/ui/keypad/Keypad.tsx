import { Key, type KeyProps } from './Key';
import { DIGIT_LAYOUT } from './layouts';
import styles from './Keypad.module.css';

export interface KeypadProps {
  keys?: readonly (string | null)[];
  kind?: KeyProps['kind'];
  /** Клавиша, которую нужно нажать следующей (подсвечивается). */
  hint?: string | null;
  /** Когда есть подсказка, остальные клавиши можно приглушить. */
  dimOthers?: boolean;
  onKey?: (label: string) => void;
}

export function Keypad({ keys = DIGIT_LAYOUT, kind = 'digit', hint = null, dimOthers = false, onKey }: KeypadProps) {
  return (
    <div className={styles.keypad} role="group" aria-label="Клавиатура">
      {keys.map((label, i) =>
        label === null ? (
          <span key={`gap-${i}`} aria-hidden="true" />
        ) : (
          <Key
            key={label}
            label={label}
            kind={kind}
            state={hint === label ? 'hint' : hint && dimOthers ? 'dimmed' : 'idle'}
            onPress={onKey}
          />
        ),
      )}
    </div>
  );
}
