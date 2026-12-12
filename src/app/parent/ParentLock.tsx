import { useEffect, useLayoutEffect, useRef } from 'react';
import styles from './parent.module.css';

const HOLD_MS = 3000;
const MAX_MOVEMENT = 18;
const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
type Corner = (typeof corners)[number];
const opposite: Record<Corner, Corner> = {
  'top-left': 'bottom-right',
  'top-right': 'bottom-left',
  'bottom-left': 'top-right',
  'bottom-right': 'top-left',
};

interface TouchStart {
  corner?: Corner;
  x: number;
  y: number;
}

export function ParentLock({ onUnlock }: { onUnlock: () => void }) {
  const unlock = useRef(onUnlock);
  useLayoutEffect(() => {
    unlock.current = onUnlock;
  }, [onUnlock]);

  useEffect(() => {
    const touches = new Map<number, TouchStart>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const reset = () => {
      cancel();
      touches.clear();
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      cancel();
      const target = event.target instanceof HTMLElement ? event.target : null;
      const corner = corners.find((value) => target?.dataset.lockCorner === value);
      touches.set(event.pointerId, { corner, x: event.clientX, y: event.clientY });
      if (touches.size !== 2) return;
      const [a, b] = touches.values();
      if (!a?.corner || opposite[a.corner] !== b?.corner) return;
      timer = setTimeout(() => {
        reset();
        unlock.current();
      }, HOLD_MS);
    };
    const move = (event: PointerEvent) => {
      const touch = touches.get(event.pointerId);
      if (!touch || Math.hypot(event.clientX - touch.x, event.clientY - touch.y) <= MAX_MOVEMENT) return;
      touch.corner = undefined;
      cancel();
    };
    const up = (event: PointerEvent) => {
      if (touches.delete(event.pointerId)) cancel();
    };

    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    document.addEventListener('visibilitychange', reset);
    window.addEventListener('blur', reset);
    return () => {
      reset();
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      document.removeEventListener('visibilitychange', reset);
      window.removeEventListener('blur', reset);
    };
  }, []);

  return corners.map((corner) => (
    <div key={corner} className={styles.corner} data-lock-corner={corner} aria-hidden="true" />
  ));
}
