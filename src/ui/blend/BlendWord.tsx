import { useRef, type CSSProperties } from 'react';
import styles from './BlendWord.module.css';
import { useWireDrag, WIRE_OVERLAP } from './useWireDrag';

export interface BlendWordProps {
  /** Слоги слова: ['МА', 'МА'], ['СО', 'ВА'], ['АУ'], ['КОТ']. Буквы — символы строки. */
  syllables: readonly string[];
  /** Сколько первых слогов уже слито: они показываются сомкнутыми, зелёным. */
  merged: number;
  /** Индекс слога, который сливается сейчас; null — ни один (например, всё слово уже слито или идёт голос). */
  active: number | null;
  /** Положение первой буквы активного слога 0…1, если ею управляет игра (показ образца, автослияние после паузы). null/undefined — управляет палец. */
  autoProgress?: number | null;
  /** Подсказка «тяни отсюда»: первая буква активного слога пульсирует, вдоль провода бежит точка. */
  hint?: boolean;
  /** Касание любой буквы (звук буквы). Индексы: слог и буква в слоге. */
  onLetter?: (syllable: number, letter: number) => void;
  /** Палец начал тянуть первую букву активного слога (сдвинул больше чем на ~8px). */
  onDragStart?: () => void;
  /** Палец двигается: прогресс 0…1 вдоль провода. */
  onDragProgress?: (progress: number) => void;
  /** Палец отпущен, не дотянув (прогресс < 0.85): буква плавно возвращается назад. */
  onDragCancel?: () => void;
  /** Буква дотянута до следующей (прогресс ≥ 0.85): слог слит. */
  onMerge?: () => void;
}

type SyllableState = 'merged' | 'active' | 'todo';

export function BlendWord({
  syllables,
  merged,
  active,
  autoProgress,
  hint = false,
  onLetter,
  onDragStart,
  onDragProgress,
  onDragCancel,
  onMerge,
}: BlendWordProps) {
  return (
    <div
      className={styles.word}
      role="group"
      aria-label={syllables.join('')}
      data-letters={Math.min(syllables.join('').length, 4)}
    >
      {syllables.map((text, i) => {
        const state: SyllableState = i < merged ? 'merged' : i === active ? 'active' : 'todo';
        return (
          <Syllable
            key={i}
            index={i}
            text={text}
            state={state}
            autoProgress={state === 'active' ? autoProgress : undefined}
            hint={hint && state === 'active'}
            resetKey={`${merged}:${active}`}
            onLetter={onLetter}
            onDragStart={onDragStart}
            onDragProgress={onDragProgress}
            onDragCancel={onDragCancel}
            onMerge={onMerge}
          />
        );
      })}
    </div>
  );
}

interface SyllableProps extends Pick<
  BlendWordProps,
  'onLetter' | 'onDragStart' | 'onDragProgress' | 'onDragCancel' | 'onMerge'
> {
  index: number;
  text: string;
  state: SyllableState;
  autoProgress?: number | null;
  hint: boolean;
  resetKey: string;
}

function Syllable({
  index,
  text,
  state,
  autoProgress,
  hint,
  resetKey,
  onLetter,
  onDragStart,
  onDragProgress,
  onDragCancel,
  onMerge,
}: SyllableProps) {
  const letters = [...text];
  const first = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const draggable = state === 'active' && letters.length > 1;
  const auto = typeof autoProgress === 'number';

  const drag = useWireDrag({
    enabled: draggable && !auto,
    resetKey,
    measure: () => {
      if (!first.current || !next.current) return 1;
      return next.current.getBoundingClientRect().left - first.current.getBoundingClientRect().right + WIRE_OVERLAP;
    },
    onTap: () => onLetter?.(index, 0),
    onDragStart,
    onDragProgress,
    onDragCancel,
    onMerge,
  });

  const progress = auto ? autoProgress : drag.progress;

  return (
    <div className={styles.syllable} data-state={state} data-syllable={index}>
      {draggable && <div className={styles.wire} data-hint={hint || undefined} aria-hidden="true" />}
      {letters.map((ch, li) => {
        const isFirst = li === 0;
        const props = {
          className: styles.letter,
          'data-kind': 'letter',
          'data-letter': li,
        };
        if (isFirst && draggable) {
          return (
            <div
              key={li}
              ref={first}
              {...props}
              data-draggable=""
              data-hint={hint || undefined}
              data-dragging={drag.dragging || undefined}
              style={{ '--p': progress } as CSSProperties}
              {...(auto ? { onPointerDown: () => onLetter?.(index, 0) } : drag.handlers)}
            >
              {ch}
            </div>
          );
        }
        return (
          <div
            key={li}
            ref={li === 1 && draggable ? next : undefined}
            {...props}
            onPointerDown={() => onLetter?.(index, li)}
          >
            {ch}
          </div>
        );
      })}
    </div>
  );
}
