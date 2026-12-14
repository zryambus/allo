import type { ReactNode } from 'react';
import styles from './ContactGrid.module.css';

/** Сетка карточек контактов: по три в ряд, на главном экране делим оставшуюся высоту между рядами. */
export function ContactGrid({ children, fit }: { children: ReactNode; fit?: boolean }) {
  return (
    <div className={styles.grid} data-fit={fit || undefined} role="group" aria-label="Контакты">
      {children}
    </div>
  );
}
