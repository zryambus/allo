// Связывает автомат звонка с React, звуком и таймерами.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AudioEngine } from '../../audio';
import { initialState, reduce, type Effect, type Env, type Event, type State } from './machine';

export interface Timing {
  /** Пауза без нажатий, после которой подсвечивается следующая цифра. */
  pauseHint: number;
  /** Задержка гудков после последней цифры, чтобы её было слышно. */
  ringDelay: number;
  /** Сколько длятся гудки до ответа (примерно два гудка). */
  ring: number;
  /** Сколько ждать действия ребёнка в разговоре. */
  wait: number;
  /** Если клипа нет (или звук недоступен), реплика всё равно «длится» столько. */
  silentLine: number;
}

export const DEFAULT_TIMING: Timing = { pauseHint: 4000, ringDelay: 500, ring: 4600, wait: 8000, silentLine: 1500 };

export interface CallFlowOptions {
  audio: AudioEngine;
  env: Env;
  onDialed?: (clean: boolean) => void;
  timing?: Timing;
}

export function useCallFlow({ audio, env, onDialed, timing = DEFAULT_TIMING }: CallFlowOptions) {
  const [state, setState] = useState<State>(initialState);
  const stateRef = useRef<State>(initialState);
  const latest = useRef({ audio, env, onDialed, timing });
  // Свежие пропсы для обработчиков и таймеров, без пересоздания dispatch.
  useLayoutEffect(() => {
    latest.current = { audio, env, onDialed, timing };
  });
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const later = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }, []);

  const dispatch = useCallback(
    (event: Event) => {
      const { state: next, effects } = reduce(stateRef.current, event, latest.current.env);
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
      // Эффекты — синхронно, ещё внутри обработчика касания: iOS разрешает звук только так.
      for (const effect of effects) run(effect);
    },
    // run объявлена ниже и использует только ссылки.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function run(effect: Effect) {
    const { audio, onDialed, timing } = latest.current;
    switch (effect.kind) {
      case 'dtmf':
        void audio.dtmf(effect.digit);
        break;
      case 'say':
        void audio.play(effect.clip, { channel: 'voice' });
        break;
      case 'fx':
        void audio.play(effect.clip, { channel: 'fx' });
        break;
      case 'line': {
        const started = Date.now();
        void audio.play(effect.clip, { channel: 'voice' }).then((result) => {
          if (result === 'interrupted') return;
          const left = result === 'missing' ? timing.silentLine - (Date.now() - started) : 0;
          if (left > 0) later(left, () => dispatch({ type: 'lineEnded', seq: effect.seq }));
          else dispatch({ type: 'lineEnded', seq: effect.seq });
        });
        break;
      }
      case 'ring':
        later(timing.ringDelay, () => {
          if (stateRef.current.phase === 'ringing') void audio.loop('loop:ringback');
        });
        break;
      case 'stopRing':
        audio.stop('loop');
        break;
      case 'stopAll':
        clearTimers();
        audio.stopAll();
        break;
      case 'dialed':
        onDialed?.(effect.clean);
        break;
    }
  }

  // Таймеры, зависящие от состояния: подсказка после паузы, длительность гудков, ожидание действия.
  useEffect(() => {
    const { env, timing } = latest.current;
    let ms: number | null = null;
    let event: Event | null = null;
    if (state.phase === 'home' && state.selected && !state.hintShown && env.step.hint === 'afterPause') {
      [ms, event] = [timing.pauseHint, { type: 'pause' }];
    } else if (state.phase === 'ringing') {
      [ms, event] = [timing.ringDelay + timing.ring, { type: 'ringDone' }];
    } else if (state.phase === 'talking' && state.waiting) {
      [ms, event] = [timing.wait, { type: 'waitTimeout' }];
    }
    if (ms === null || !event) return;
    const fire = event;
    const id = setTimeout(() => dispatch(fire), ms);
    return () => clearTimeout(id);
  }, [state, dispatch]);

  // Ушли с экрана — тишина и никаких отложенных действий.
  useEffect(
    () => () => {
      clearTimers();
      latest.current.audio.stopAll();
    },
    [clearTimers],
  );

  return { state, dispatch };
}
