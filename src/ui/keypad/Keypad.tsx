import type { ReactNode } from 'react';
import { CallButton } from '../phone/CallButton';
import { usePress } from '../usePress';
import { Key, type KeyProps } from './Key';
import { DIGIT_LAYOUT } from './layouts';
import styles from './Keypad.module.css';

export interface KeypadProps {
  keys?: readonly string[];
  kind?: KeyProps['kind'];
  /** Клавиша, которую нужно нажать следующей (подсвечивается). */
  hint?: string | null;
  /** Когда есть подсказка, остальные клавиши можно приглушить. */
  dimOthers?: boolean;
  onKey?: (label: string) => void;
  /** Переключатель режима занимает левую ячейку нижнего ряда. */
  corner?: ReactNode;
  call?: { disabled?: boolean; onPress?: () => void };
  backspace?: { label: string; onPress?: () => void };
}

export function Keypad({
  keys = DIGIT_LAYOUT,
  kind = 'digit',
  hint = null,
  dimOthers = false,
  onKey,
  corner,
  call,
  backspace,
}: KeypadProps) {
  const buttons = keys.map((label) => (
    <Key
      key={label}
      label={label}
      kind={kind}
      state={hint === label ? 'hint' : hint && dimOthers ? 'dimmed' : 'idle'}
      onPress={onKey}
    />
  ));
  // Если последний ряд заполнен, переключатель открывает новый ряд под клавишами.
  if (corner || call) {
    const rowStart = keys.length - (keys.length % 3);
    buttons.splice(rowStart, 0, <div key="mode">{corner}</div>);
  }
  return (
    <div className={styles.keypad} role="group" aria-label="Клавиатура">
      {buttons}
      {call && (
        <>
          <CallButton variant="accept" label="Позвонить" size="dial" {...call} />
          {backspace && <BackspaceKey {...backspace} />}
        </>
      )}
    </div>
  );
}

function BackspaceKey({ label, onPress }: NonNullable<KeypadProps['backspace']>) {
  const { pressed, handlers } = usePress(onPress);
  return (
    <button type="button" className={styles.erase} aria-label={label} data-pressed={pressed || undefined} {...handlers}>
      <svg
        width="38"
        height="38"
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M13 6H27Q29 6 29 8V24Q29 26 27 26H13L3 16Z M15 12l8 8m0-8-8 8" />
      </svg>
    </button>
  );
}
