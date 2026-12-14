import { usePress } from '../usePress';
import { HandIcon } from './HandIcon';
import { HandsetIcon } from './HandsetIcon';
import styles from './CallButton.module.css';

export interface CallButtonProps {
  /** accept — зелёная трубка (позвонить / ответить), hangup — красная (положить трубку), wave — ладошка «помахать». */
  variant: 'accept' | 'hangup' | 'wave';
  label: string;
  /** Пульсировать, привлекая внимание (входящий звонок). */
  attention?: boolean;
  size?: 'normal' | 'large' | 'dial';
  disabled?: boolean;
  onPress?: () => void;
}

export function CallButton({ variant, label, attention = false, size = 'normal', disabled, onPress }: CallButtonProps) {
  const { pressed, handlers } = usePress(onPress, { disabled });
  return (
    <button
      type="button"
      className={styles.button}
      data-variant={variant}
      data-size={size}
      data-attention={attention || undefined}
      data-pressed={pressed || undefined}
      disabled={disabled}
      aria-label={label}
      {...handlers}
    >
      {variant === 'wave' ? <HandIcon className={styles.icon} /> : <HandsetIcon className={styles.icon} />}
    </button>
  );
}
