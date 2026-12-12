import type { ReactNode } from 'react';
import styles from './ContactGrid.module.css';

/** Сетка карточек контактов: по три в ряд, карточки квадратные и крупные. */
export function ContactGrid({ children }: { children: ReactNode }) {
  return (
    <div className={styles.grid} role="group" aria-label="Контакты">
      {children}
    </div>
  );
}
