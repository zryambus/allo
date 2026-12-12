import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine, PlayResult } from '../../audio';
import { incomingCallers, pack } from '../../content';
import { useIncomingFlow } from './useIncomingFlow';

function audioStub() {
  const engine = {
    loop: vi.fn(() => new Promise<PlayResult>(() => {})),
    stop: vi.fn(),
    play: vi.fn(() => Promise.resolve<PlayResult>('ended')),
    playSequence: vi.fn((items: readonly string[], options?: { onStep?: (index: number) => void }) => {
      items.forEach((_, index) => options?.onStep?.(index));
      return Promise.resolve<PlayResult>('ended');
    }),
  };
  return { audio: engine as unknown as AudioEngine, engine };
}

const callers = incomingCallers(pack);

describe('useIncomingFlow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('ждёт cooldown от начала сессии, затем предлагает звонок', () => {
    const { audio } = audioStub();
    const { result } = renderHook(() =>
      useIncomingFlow({
        audio,
        callers,
        step: 0,
        canRing: false,
        onAccept: vi.fn(),
        onComplete: vi.fn(),
        timing: { cooldown: 100 },
      }),
    );

    expect(result.current.offer()).toBe(false);
    act(() => vi.advanceTimersByTime(99));
    expect(result.current.offer()).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    act(() => expect(result.current.offer()).toBe(true));
    expect(result.current.call?.caller.contact).toEqual(callers[0]!.contact);
  });

  it('даёт чистое завершение на первой ступени, даже если ребёнок ответил сразу', () => {
    const { audio } = audioStub();
    const onAccept = vi.fn();
    const onComplete = vi.fn();
    const { result } = renderHook(() =>
      useIncomingFlow({
        audio,
        callers,
        step: 0,
        canRing: false,
        onAccept,
        onComplete,
        timing: { cooldown: 10 },
      }),
    );

    act(() => vi.advanceTimersByTime(10));
    act(() => {
      result.current.offer();
      result.current.accept();
    });
    expect(onComplete).toHaveBeenCalledWith(true);
    expect(onAccept).toHaveBeenCalledWith(callers[0]!.contact.id);
    expect(result.current.call).toBeNull();
  });

  it('на второй ступени засчитывает только все нажатые слоги без подсказки', () => {
    const { audio, engine } = audioStub();
    const misha = callers.filter(({ contact }) => contact.word === 'МИША');
    const onComplete = vi.fn();
    const { result } = renderHook(() =>
      useIncomingFlow({
        audio,
        callers: misha,
        step: 1,
        canRing: false,
        onAccept: vi.fn(),
        onComplete,
        timing: { cooldown: 10, hint: 100 },
      }),
    );

    act(() => vi.advanceTimersByTime(10));
    act(() => result.current.offer());
    act(() => {
      result.current.tapSyllable(0);
      result.current.tapSyllable(1);
      result.current.accept();
    });

    expect(engine.play).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledWith(true);
  });

  it('подсказка сбрасывает чистое завершение и звучит по бездействию', () => {
    const { audio, engine } = audioStub();
    const misha = callers.filter(({ contact }) => contact.word === 'МИША');
    const onComplete = vi.fn();
    const { result } = renderHook(() =>
      useIncomingFlow({
        audio,
        callers: misha,
        step: 1,
        canRing: false,
        onAccept: vi.fn(),
        onComplete,
        timing: { cooldown: 10, hint: 50 },
      }),
    );

    act(() => vi.advanceTimersByTime(10));
    act(() => result.current.offer());
    act(() => vi.advanceTimersByTime(49));
    expect(engine.play).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(engine.play).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.tapSyllable(0);
      result.current.tapSyllable(1);
      result.current.accept();
    });
    expect(onComplete).toHaveBeenCalledWith(false);
  });

  it('синхронизирует слияние, слоги и слово, игнорируя поздние события после закрытия', () => {
    const misha = callers.find(({ contact }) => contact.word === 'МИША')!;
    let onStep: ((index: number) => void) | undefined;
    const clips: string[] = [];
    const engine = {
      loop: vi.fn(() => new Promise<PlayResult>(() => {})),
      stop: vi.fn(),
      play: vi.fn(() => Promise.resolve<PlayResult>('ended')),
      playSequence: vi.fn((items: readonly string[], options?: { onStep?: (index: number) => void }) => {
        clips.push(...items);
        onStep = options?.onStep;
        return new Promise<PlayResult>(() => {});
      }),
    } as unknown as AudioEngine;
    const { result } = renderHook(() =>
      useIncomingFlow({
        audio: engine,
        callers: [misha],
        step: 0,
        canRing: false,
        onAccept: vi.fn(),
        onComplete: vi.fn(),
        timing: { cooldown: 10 },
      }),
    );

    act(() => vi.advanceTimersByTime(10));
    act(() => result.current.offer());
    expect(clips).toEqual([
      ...misha.syllables.flatMap((syllable) => [
        ...(syllable.blendClipId ? [syllable.blendClipId] : []),
        syllable.clipId,
      ]),
      misha.wordClipId,
    ]);

    act(() => onStep?.(0));
    expect(result.current.call?.activeSyllable).toBe(0);
    act(() => onStep?.(1));
    expect(result.current.call?.activeSyllable).toBe(0);
    act(() => onStep?.(2));
    expect(result.current.call?.activeSyllable).toBe(1);
    act(() => onStep?.(3));
    expect(result.current.call?.activeSyllable).toBe(1);
    act(() => onStep?.(4));
    expect(result.current.call?.activeSyllable).toBeNull();

    act(() => result.current.decline());
    act(() => onStep?.(0));
    expect(result.current.call).toBeNull();
  });
});
