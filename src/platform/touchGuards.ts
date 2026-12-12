// Защита от случайных жестов ребёнка. CSS (touch-action, user-select) закрывает не всё:
// iOS Safari игнорирует user-scalable=no, поэтому щипок и жесты глушим вручную.
export function installTouchGuards(target: Document = document): () => void {
  const prevent = (e: Event) => e.preventDefault();
  const preventMultiTouch = (e: TouchEvent) => {
    if (e.touches.length > 1) e.preventDefault();
  };
  const opts: AddEventListenerOptions = { passive: false };

  target.addEventListener('gesturestart', prevent, opts); // iOS: щипок
  target.addEventListener('touchmove', preventMultiTouch, opts);
  target.addEventListener('contextmenu', prevent, opts); // долгое нажатие
  target.addEventListener('dblclick', prevent, opts);

  return () => {
    target.removeEventListener('gesturestart', prevent);
    target.removeEventListener('touchmove', preventMultiTouch);
    target.removeEventListener('contextmenu', prevent);
    target.removeEventListener('dblclick', prevent);
  };
}
