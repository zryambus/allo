import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlendWord } from './BlendWord';

// В jsdom раскладки нет: плитки 80px, между первой и второй буквой 20px, запас 6px => дистанция 26px.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = Number(this.getAttribute('data-letter') ?? 0);
    const left = i * 100;
    return { left, right: left + 80, top: 0, bottom: 80, width: 80, height: 80, x: left, y: 0, toJSON() {} };
  });
});
afterEach(() => vi.restoreAllMocks());

function setup(props: Partial<React.ComponentProps<typeof BlendWord>> = {}) {
  const cb = {
    onLetter: vi.fn(),
    onDragStart: vi.fn(),
    onDragProgress: vi.fn(),
    onDragCancel: vi.fn(),
    onMerge: vi.fn(),
  };
  const view = render(<BlendWord syllables={['СО', 'ВА']} merged={0} active={0} {...cb} {...props} />);
  const letters = view.container.querySelectorAll<HTMLElement>('[data-kind="letter"]');
  return { cb, letters, view };
}

describe('BlendWord', () => {
  it('касание без движения — звук буквы с индексами слога и буквы', () => {
    const { cb, letters } = setup();
    fireEvent.pointerDown(letters[0]!, { clientX: 10 });
    fireEvent.pointerUp(letters[0]!, { clientX: 10 });
    expect(cb.onLetter).toHaveBeenCalledWith(0, 0);
    fireEvent.pointerDown(letters[3]!);
    expect(cb.onLetter).toHaveBeenCalledWith(1, 1);
    expect(cb.onDragStart).not.toHaveBeenCalled();
  });

  it('протянули дальше 85% — один onMerge', () => {
    const { cb, letters } = setup();
    fireEvent.pointerDown(letters[0]!, { clientX: 100 });
    fireEvent.pointerMove(letters[0]!, { clientX: 112 });
    expect(cb.onDragStart).toHaveBeenCalledTimes(1);
    expect(cb.onDragProgress).toHaveBeenLastCalledWith(12 / 26);
    fireEvent.pointerMove(letters[0]!, { clientX: 130 });
    fireEvent.pointerMove(letters[0]!, { clientX: 140 });
    fireEvent.pointerUp(letters[0]!, { clientX: 140 });
    expect(cb.onMerge).toHaveBeenCalledTimes(1);
    expect(cb.onDragCancel).not.toHaveBeenCalled();
    expect(cb.onLetter).not.toHaveBeenCalled();
  });

  it('отпустили рано — onDragCancel, без слияния; буква возвращается', () => {
    const { cb, letters } = setup();
    fireEvent.pointerDown(letters[0]!, { clientX: 100 });
    fireEvent.pointerMove(letters[0]!, { clientX: 112 });
    expect(letters[0]!.style.getPropertyValue('--p')).not.toBe('0');
    fireEvent.pointerUp(letters[0]!, { clientX: 112 });
    expect(cb.onDragCancel).toHaveBeenCalledTimes(1);
    expect(cb.onMerge).not.toHaveBeenCalled();
    expect(letters[0]!.style.getPropertyValue('--p')).toBe('0');
  });

  it('слитые слоги помечены data-state="merged"', () => {
    const { view } = setup({ merged: 1, active: 1 });
    const states = [...view.container.querySelectorAll('[data-syllable]')].map((s) => s.getAttribute('data-state'));
    expect(states).toEqual(['merged', 'active']);
    const done = setup({ syllables: ['МА', 'МА'], merged: 2, active: null });
    expect(done.view.container.querySelectorAll('[data-state="merged"]')).toHaveLength(2);
  });

  it('autoProgress ставит букву и игнорирует палец', () => {
    const { cb, letters } = setup({ autoProgress: 0.5 });
    expect(letters[0]!.style.getPropertyValue('--p')).toBe('0.5');
    fireEvent.pointerDown(letters[0]!, { clientX: 100 });
    fireEvent.pointerMove(letters[0]!, { clientX: 140 });
    fireEvent.pointerUp(letters[0]!, { clientX: 140 });
    expect(cb.onDragStart).not.toHaveBeenCalled();
    expect(cb.onMerge).not.toHaveBeenCalled();
    expect(letters[0]!.style.getPropertyValue('--p')).toBe('0.5');
  });
});
