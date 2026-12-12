import { useCallback, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';

// Реакция на касание, а не на click: click на мобильных приходит позже и только после отпускания,
// а ребёнку нужен мгновенный отклик. Состояние pressed — свой аналог :active (iOS его не всегда включает).
export function usePress(onPress?: () => void, { disabled = false }: { disabled?: boolean } = {}) {
  const [pressed, setPressed] = useState(false);

  const onPointerDown = useCallback(
    (e: PointerEvent) => {
      if (disabled || e.button > 0) return;
      setPressed(true);
      vibrate();
      onPress?.();
    },
    [disabled, onPress],
  );
  const release = useCallback(() => setPressed(false), []);

  // Клавиатура (взрослый с компьютером, скринридер): click без указателя имеет detail === 0.
  const onClick = useCallback(
    (e: MouseEvent) => {
      if (!disabled && e.detail === 0) onPress?.();
    },
    [disabled, onPress],
  );
  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === ' ') e.preventDefault();
  }, []);

  return {
    pressed,
    handlers: {
      onPointerDown,
      onPointerUp: release,
      onPointerCancel: release,
      onPointerLeave: release,
      onClick,
      onKeyDown,
    },
  };
}

function vibrate() {
  // Android: короткий отклик. На iOS Vibration API нет — молча пропускаем.
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(8);
}
