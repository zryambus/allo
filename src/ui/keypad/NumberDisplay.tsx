import styles from './NumberDisplay.module.css';

export interface NumberDisplayProps {
  /** Номер, который нужно набрать. */
  target: string;
  /** Сколько цифр уже набрано. */
  progress: number;
  /** Подсвечивать следующую цифру (на поздних ступенях подсказка появляется только после паузы). */
  showHint?: boolean;
}

/** Номер крупно: набранные цифры яркие, следующая подсвечена, остальные бледные. */
export function NumberDisplay({ target, progress, showHint = true }: NumberDisplayProps) {
  return (
    <div className={styles.number} aria-label={`Номер ${target.split('').join(' ')}`}>
      {target.split('').map((digit, i) => {
        const state = i < progress ? 'done' : i === progress && showHint ? 'next' : 'todo';
        return (
          <span key={i} className={styles.digit} data-state={state} aria-hidden="true">
            {digit}
          </span>
        );
      })}
    </div>
  );
}
