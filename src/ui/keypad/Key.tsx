import { usePress } from '../usePress';
import styles from './Key.module.css';

export type KeyState = 'idle' | 'hint' | 'dimmed';

export interface KeyProps {
  label: string;
  state?: KeyState;
  /** Буквы крупнее и другим цветом, чтобы не путать с цифрами. */
  kind?: 'digit' | 'letter';
  onPress?: (label: string) => void;
}

export function Key({ label, state = 'idle', kind = 'digit', onPress }: KeyProps) {
  const { pressed, handlers } = usePress(onPress ? () => onPress(label) : undefined);
  return (
    <button
      type="button"
      className={styles.key}
      data-state={state}
      data-kind={kind}
      data-pressed={pressed || undefined}
      aria-label={label}
      {...handlers}
    >
      {label}
    </button>
  );
}
