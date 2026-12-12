import type { ReactNode } from 'react';
import { Battery } from './Battery';
import styles from './PhoneFrame.module.css';

export interface PhoneFrameProps {
  children: ReactNode;
  /** Заряд для строки состояния; не задан — батарейка не показывается. */
  battery?: number;
  /** Фон экрана (например, затемнённый во время звонка). */
  tone?: 'default' | 'call';
}

/** Экран телефона на всю страницу: строка состояния сверху, содержимое ниже. Учитывает вырез экрана. */
export function PhoneFrame({ children, battery, tone = 'default' }: PhoneFrameProps) {
  return (
    <div className={styles.frame} data-tone={tone}>
      <header className={styles.status}>
        <SignalBars />
        {battery !== undefined && <Battery level={battery} />}
      </header>
      <div className={styles.content}>{children}</div>
    </div>
  );
}

function SignalBars() {
  return (
    <svg className={styles.signal} viewBox="0 0 28 20" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={i * 7} y={14 - i * 4.5} width="5" height={6 + i * 4.5} rx="1.5" fill="currentColor" />
      ))}
    </svg>
  );
}
