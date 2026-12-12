import { usePress } from '../usePress';
import { HandsetIcon } from './HandsetIcon';
import styles from './CallButton.module.css';

export interface CallButtonProps {
  /** accept — зелёная трубка (позвонить / ответить), hangup — красная (положить трубку). */
  variant: 'accept' | 'hangup';
  label: string;
  /** Пульсировать, привлекая внимание (входящий звонок). */
  attention?: boolean;
  size?: 'normal' | 'large';
  onPress?: () => void;
}

export function CallButton({ variant, label, attention = false, size = 'normal', onPress }: CallButtonProps) {
  const { pressed, handlers } = usePress(onPress);
  return (
    <button
      type="button"
      className={styles.button}
      data-variant={variant}
      data-size={size}
      data-attention={attention || undefined}
      data-pressed={pressed || undefined}
      aria-label={label}
      {...handlers}
    >
      <HandsetIcon className={styles.icon} />
    </button>
  );
}
