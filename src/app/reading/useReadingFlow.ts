// Связывает автомат «Буквенного телефона» со звуком, таймерами и анимацией автослияния.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AudioEngine } from '../../audio';
import {
  reduceReading,
  startItem,
  type ReadingEffect,
  type ReadingEnv,
  type ReadingEvent,
  type ReadingState,
} from './machine';

export interface ReadingTiming {
  /** Пауза без действий до подсказки; вторая такая же — буква едет сама. */
  pause: number;
  /** Сколько буква едет сама (образец, автослияние). */
  slide: number;
  /** Если клипа нет (или звук недоступен), реплика «длится» столько. */
  silentLine: number;
}

export const DEFAULT_READING_TIMING: ReadingTiming = { pause: 5000, slide: 1200, silentLine: 1200 };

export interface ReadingFlowOptions {
  audio: AudioEngine;
  env: ReadingEnv;
  onRead?: (clean: boolean) => void;
  onCall?: (contactId: string) => void;
  timing?: ReadingTiming;
}

export function useReadingFlow({ audio, env, onRead, onCall, timing = DEFAULT_READING_TIMING }: ReadingFlowOptions) {
  const [initial] = useState(() => startItem(env, 0));
  const [state, setState] = useState<ReadingState>(initial.state);
  const stateRef = useRef<ReadingState>(initial.state);
  const latest = useRef({ audio, env, onRead, onCall, timing });
  useLayoutEffect(() => {
    latest.current = { audio, env, onRead, onCall, timing };
  });
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [slide, setSlide] = useState<{ key: number; progress: number } | null>(null);

  const later = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const runRef = useRef<(effect: ReadingEffect) => void>(() => {});

  const dispatch = useCallback((event: ReadingEvent) => {
    const { state: next, effects } = reduceReading(stateRef.current, event, latest.current.env);
    if (next === stateRef.current && !effects.length) return;
    stateRef.current = next;
    setState(next);
    // Синхронно, в обработчике касания: iOS разрешает звук только так.
    for (const effect of effects) runRef.current(effect);
  }, []);

  useLayoutEffect(() => {
    runRef.current = (effect: ReadingEffect) => {
      const { audio, onRead, onCall, timing } = latest.current;
      switch (effect.kind) {
        case 'say':
          void audio.play(effect.clip, { channel: 'voice' });
          break;
        case 'stopVoice':
          audio.stop('voice');
          break;
        case 'line': {
          const started = Date.now();
          const done = () => dispatch({ type: 'lineEnded', seq: effect.seq });
          const wait = (result: string) => {
            if (result === 'interrupted') return;
            const left = result === 'missing' ? timing.silentLine - (Date.now() - started) : 0;
            if (left > 0) later(left, done);
            else done();
          };
          if (effect.clips.length) void audio.playSequence(effect.clips, { channel: 'voice' }).then(wait);
          else {
            // Пустая реплика — пауза на время анимации; прерываем прежнюю фразу, как настоящая реплика.
            audio.stop('voice');
            wait('missing');
          }
          break;
        }
        case 'call':
          onCall?.(effect.contactId);
          break;
        case 'read':
          onRead?.(effect.clean);
          break;
      }
    };
  });

  // Вступление первого задания — при появлении экрана (звук уже разблокирован включением телефона).
  // Уход из режима — тишина и никаких отложенных действий. (В StrictMode эффект повторяется — вступление тоже.)
  useEffect(() => {
    const pending = timers.current;
    for (const effect of initial.effects) runRef.current(effect);
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
      latest.current.audio.stop('voice');
    };
  }, [initial]);

  // Таймер паузы: подсказка, затем автослияние.
  useEffect(() => {
    const waiting =
      (state.phase === 'find' && state.stage === 'ready' && !state.hint) ||
      (state.phase === 'blend' && state.stage === 'ready');
    if (!waiting) return;
    const id = setTimeout(() => dispatch({ type: 'pause' }), latest.current.timing.pause);
    return () => clearTimeout(id);
  }, [state, dispatch]);

  // Буква едет сама (образец или автослияние): плавный прогресс 0 → 1.
  const sliding = state.phase === 'blend' && (state.stage === 'demo' || state.stage === 'auto');
  const slideKey = sliding ? state.seq : null;
  useEffect(() => {
    if (slideKey === null) return;
    const start = performance.now();
    const duration = latest.current.timing.slide;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setSlide({ key: slideKey, progress: p });
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [slideKey]);

  const autoProgress = slideKey === null ? null : slide?.key === slideKey ? slide.progress : 0;
  return { state, dispatch, autoProgress };
}
