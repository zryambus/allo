import { usePress } from '../usePress';
import styles from './ModeSwitch.module.css';

export interface ModeSwitchProps {
  /** Текущий режим; кнопка показывает тот, на который переключит. */
  mode: 'digits' | 'letters';
  onToggle?: () => void;
}

export function ModeSwitch({ mode, onToggle }: ModeSwitchProps) {
  const { pressed, handlers } = usePress(onToggle);
  const toLetters = mode === 'digits';
  return (
    <button
      type="button"
      className={styles.switch}
      data-mode={mode}
      data-pressed={pressed || undefined}
      aria-label={toLetters ? 'Буквы' : 'Цифры'}
      {...handlers}
    >
      {toLetters ? 'АБ' : '12'}
    </button>
  );
}
