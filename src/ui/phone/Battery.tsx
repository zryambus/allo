import styles from './Battery.module.css';

export interface BatteryProps {
  /** Уровень заряда 0…1. Это лимит времени сессии: «телефон разрядился — пора заряжаться». */
  level: number;
  charging?: boolean;
}

export function Battery({ level, charging = false }: BatteryProps) {
  const clamped = Math.min(1, Math.max(0, level));
  const tone = clamped > 0.5 ? 'high' : clamped > 0.2 ? 'mid' : 'low';
  return (
    <div
      className={styles.battery}
      data-tone={tone}
      data-charging={charging || undefined}
      role="meter"
      aria-label="Заряд телефона"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      <div className={styles.fill} style={{ width: `${clamped * 100}%` }} />
      {charging && (
        <svg className={styles.bolt} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M13 2 L4 14 H11 L10 22 L20 9 H13 Z" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}
