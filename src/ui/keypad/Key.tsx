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
  const symbol = label === '*' || label === '#';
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
      {symbol ? (
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          stroke="currentColor"
          strokeWidth="3.3"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path
            d={label === '*' ? 'M16 4v24 M5.6 10l20.8 12 M5.6 22l20.8-12' : 'M13 4L9 28 M23 4l-4 24 M5 12h23 M4 20h23'}
          />
        </svg>
      ) : (
        label
      )}
    </button>
  );
}
