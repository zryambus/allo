import { fireEvent, render, act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParentLock } from './ParentLock';

function touch(corner: string, pointerId: number) {
  const target = document.querySelector<HTMLElement>(`[data-lock-corner="${corner}"]`)!;
  fireEvent.pointerDown(target, { pointerId, pointerType: 'touch', clientX: 8, clientY: 8 });
}

describe('ParentLock', () => {
  afterEach(() => vi.useRealTimers());

  it('открывает зону только после трёх секунд двух касаний противоположных углов', () => {
    vi.useFakeTimers();
    const onUnlock = vi.fn();
    render(<ParentLock onUnlock={onUnlock} />);

    touch('top-left', 1);
    act(() => vi.advanceTimersByTime(3500));
    expect(onUnlock).not.toHaveBeenCalled();

    touch('bottom-right', 2);
    act(() => vi.advanceTimersByTime(2999));
    expect(onUnlock).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onUnlock).toHaveBeenCalledOnce();
  });

  it('не открывает зону при раннем отпускании, неверных углах, мыши или сдвиге пальца', () => {
    vi.useFakeTimers();
    const onUnlock = vi.fn();
    render(<ParentLock onUnlock={onUnlock} />);

    touch('top-left', 1);
    touch('bottom-right', 2);
    fireEvent.pointerUp(document, { pointerId: 1, pointerType: 'touch' });
    act(() => vi.advanceTimersByTime(4000));
    expect(onUnlock).not.toHaveBeenCalled();
    fireEvent.pointerUp(document, { pointerId: 2, pointerType: 'touch' });

    touch('top-left', 3);
    touch('bottom-left', 4);
    act(() => vi.advanceTimersByTime(4000));
    expect(onUnlock).not.toHaveBeenCalled();
    fireEvent.pointerUp(document, { pointerId: 3, pointerType: 'touch' });
    fireEvent.pointerUp(document, { pointerId: 4, pointerType: 'touch' });

    fireEvent.pointerDown(document.querySelector('[data-lock-corner="top-left"]')!, {
      pointerId: 5,
      pointerType: 'mouse',
      clientX: 8,
      clientY: 8,
    });
    expect(onUnlock).not.toHaveBeenCalled();

    touch('top-left', 6);
    touch('bottom-right', 7);
    fireEvent.pointerMove(document, { pointerId: 6, pointerType: 'touch', clientX: 40, clientY: 8 });
    act(() => vi.advanceTimersByTime(4000));
    expect(onUnlock).not.toHaveBeenCalled();
  });
});
