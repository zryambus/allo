import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';

/** Насколько первая буква «заезжает» на следующую при полном слиянии, px. Тот же запас — в CSS (--overlap). */
export const WIRE_OVERLAP = 6;
/** С какого сдвига касание считается тягой, а не нажатием, px. */
const DRAG_THRESHOLD = 8;
/** Прогресс, с которого слог считается слитым. */
export const MERGE_AT = 0.85;

export interface WireDragOptions {
  /** Тянуть можно только первую букву активного слога, у которого есть следующая буква. */
  enabled: boolean;
  /** Меняется, когда игра перешла к другому слогу: прогресс сбрасывается. */
  resetKey: unknown;
  /** Расстояние до следующей буквы по раскладке, px (≥ 1). */
  measure: () => number;
  onTap?: () => void;
  onDragStart?: () => void;
  onDragProgress?: (progress: number) => void;
  onDragCancel?: () => void;
  onMerge?: () => void;
}

type Phase = 'idle' | 'pressed' | 'dragging' | 'merged';

/** Тяга первой буквы вдоль провода: прогресс 0…1 по сдвигу пальца по оси X. */
export function useWireDrag(opts: WireDragOptions) {
  // Прогресс привязан к resetKey: когда игра перешла к другому слогу, старое значение не действует.
  const [stored, setStored] = useState({ key: opts.resetKey, value: 0 });
  const progress = Object.is(stored.key, opts.resetKey) ? stored.value : 0;
  const [dragging, setDragging] = useState(false);
  const phase = useRef<Phase>('idle');
  const startX = useRef(0);
  const distance = useRef(1);
  // Свежие колбэки без переподписки обработчиков.
  const latest = useRef(opts);
  useLayoutEffect(() => {
    latest.current = opts;
  });

  const onPointerDown = useCallback((e: PointerEvent<HTMLElement>) => {
    if (!latest.current.enabled || e.button > 0) return;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Указатель мог уже исчезнуть — тянуть всё равно можно по событиям элемента.
    }
    phase.current = 'pressed';
    startX.current = e.clientX;
    distance.current = Math.max(1, latest.current.measure());
  }, []);

  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    const p = phase.current;
    if (p !== 'pressed' && p !== 'dragging') return;
    const dx = e.clientX - startX.current;
    if (p === 'pressed') {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      phase.current = 'dragging';
      setDragging(true);
      latest.current.onDragStart?.();
    }
    const value = Math.min(1, Math.max(0, dx / distance.current));
    setStored({ key: latest.current.resetKey, value });
    latest.current.onDragProgress?.(value);
    if (value >= MERGE_AT) {
      phase.current = 'merged';
      setDragging(false);
      latest.current.onMerge?.();
    }
  }, []);

  const finish = useCallback((e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const p = phase.current;
    if (p === 'idle') return;
    phase.current = 'idle';
    setDragging(false);
    if (p === 'pressed') {
      if (!cancelled) latest.current.onTap?.();
    } else if (p === 'dragging') {
      setStored({ key: latest.current.resetKey, value: 0 });
      latest.current.onDragCancel?.();
    }
    // После слияния (merged) буква остаётся у следующей до смены resetKey.
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Захват уже снят.
    }
  }, []);

  return {
    progress,
    dragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: PointerEvent<HTMLElement>) => finish(e, false),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => finish(e, true),
    },
  };
}
