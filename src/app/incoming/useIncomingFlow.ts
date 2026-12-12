import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AudioEngine } from '../../audio';
import type { IncomingCaller } from '../../content';
import { hasReadEverySyllable, reduceIncoming, type IncomingState } from './machine';

export interface IncomingTiming {
  /** Минимальное время от запуска игры и между входящими. */
  cooldown: number;
  /** Сколько звонит телефон без ответа. */
  ring: number;
  /** Через сколько секунд бездействия на второй ступени звучит подсказка. */
  hint: number;
}

export const DEFAULT_INCOMING_TIMING: IncomingTiming = { cooldown: 180_000, ring: 20_000, hint: 5_000 };

export interface IncomingFlowOptions {
  audio: AudioEngine;
  callers: readonly IncomingCaller[];
  step: number;
  /** true только пока телефон свободен и ребёнок не занят действием. */
  canRing: boolean;
  onAccept: (contactId: string) => void;
  onComplete: (clean: boolean) => void;
  timing?: Partial<IncomingTiming>;
}

export interface IncomingCall {
  caller: IncomingCaller;
  activeSyllable: number | null;
}

/** Входящие звонки запускаются только на свободном экране или явной границе упражнения. */
export function useIncomingFlow({
  audio,
  callers,
  step,
  canRing,
  onAccept,
  onComplete,
  timing: timingOverrides,
}: IncomingFlowOptions) {
  const timing = { ...DEFAULT_INCOMING_TIMING, ...timingOverrides };
  const [incoming, setIncoming] = useState<IncomingState | null>(null);
  const incomingRef = useRef<IncomingState | null>(null);
  const sessionStartedAt = useRef<number | null>(null);
  const lastOfferAt = useRef(Number.NEGATIVE_INFINITY);
  const callerCursor = useRef(0);
  const [activityVersion, setActivityVersion] = useState(0);
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const offerRef = useRef<() => boolean>(() => false);
  const latest = useRef({ audio, callers, step, canRing, onAccept, onComplete, timing });
  useLayoutEffect(() => {
    latest.current = { audio, callers, step, canRing, onAccept, onComplete, timing };
  });
  useEffect(() => {
    sessionStartedAt.current = Date.now();
  }, []);

  const send = useCallback((event: Parameters<typeof reduceIncoming>[1]) => {
    const next = reduceIncoming(incomingRef.current, event);
    incomingRef.current = next;
    setIncoming(next);
    return next;
  }, []);

  const close = useCallback(() => {
    send({ type: 'close' });
    latest.current.audio.stop('loop');
    latest.current.audio.stop('voice');
  }, [send]);

  const offer = useCallback((): boolean => {
    const now = Date.now();
    const { callers, audio, timing } = latest.current;
    const startedAt = sessionStartedAt.current;
    if (startedAt === null || incomingRef.current || !callers.length || document.visibilityState !== 'visible')
      return false;
    const availableAt = Math.max(startedAt + timing.cooldown, lastOfferAt.current + timing.cooldown);
    if (now < availableAt) return false;

    const caller = callers[callerCursor.current % callers.length]!;
    callerCursor.current += 1;
    lastOfferAt.current = now;
    send({ type: 'offer', caller });
    void audio.loop('loop:ringtone');
    return true;
  }, [send]);

  useLayoutEffect(() => {
    offerRef.current = offer;
  }, [offer]);

  const accept = useCallback(() => {
    const current = incomingRef.current;
    if (!current) return;
    const clean = latest.current.step === 0 || (hasReadEverySyllable(current) && !current.hinted);
    latest.current.onComplete(clean);
    close();
    latest.current.onAccept(current.caller.contact.id);
  }, [close]);

  const decline = useCallback(() => {
    if (!incomingRef.current) return;
    close();
  }, [close]);

  const tapSyllable = useCallback(
    (index: number) => {
      const current = incomingRef.current;
      if (!current || latest.current.step === 0 || !current.caller.syllables[index]) return;
      const next = send({ type: 'readSyllable', syllable: index });
      if (!next) return;
      setActivityVersion((version) => version + 1);
      void latest.current.audio.play(next.caller.syllables[index]!.clipId, { channel: 'voice' });
    },
    [send],
  );

  const call: IncomingCall | null = incoming
    ? { caller: incoming.caller, activeSyllable: incoming.activeSyllable }
    : null;
  const callerId = incoming?.caller.contact.id;
  const activeCaller = incoming?.caller;

  // Первая ступень читает имя сама. Слияние и чёткий слог подсвечивают одну букву подряд.
  useEffect(() => {
    if (!activeCaller || latest.current.step !== 0) return;
    const caller = activeCaller;
    let active = true;
    const fallbackTimers: number[] = [];
    const items: { clipId: string; syllable: number | null }[] = [];
    caller.syllables.forEach((syllable, index) => {
      if (syllable.blendClipId) items.push({ clipId: syllable.blendClipId, syllable: index });
      items.push({ clipId: syllable.clipId, syllable: index });
    });
    if (caller.syllables.length > 1 && caller.wordClipId) {
      items.push({ clipId: caller.wordClipId, syllable: null });
    }
    const finish = (result: string) => {
      if (!active || result === 'interrupted') return;
      const complete = () => {
        if (active && incomingRef.current?.caller.contact.id === caller.contact.id) {
          send({ type: 'highlight', syllable: null });
        }
      };
      if (result === 'missing') {
        let elapsed = 0;
        if (caller.syllables.length) send({ type: 'highlight', syllable: 0 });
        for (const [index, syllable] of caller.syllables.entries()) {
          elapsed += syllable.durationMs;
          fallbackTimers.push(
            window.setTimeout(() => {
              if (active && incomingRef.current?.caller.contact.id === caller.contact.id) {
                send({ type: 'highlight', syllable: index + 1 < caller.syllables.length ? index + 1 : null });
              }
            }, elapsed),
          );
        }
      } else complete();
    };
    if (!items.length) finish('missing');
    else {
      void latest.current.audio
        .playSequence(
          items.map((item) => item.clipId),
          {
            channel: 'voice',
            onStep: (index) => {
              if (active && incomingRef.current?.caller.contact.id === caller.contact.id) {
                send({ type: 'highlight', syllable: items[index]?.syllable ?? null });
              }
            },
          },
        )
        .then(finish);
    }
    return () => {
      active = false;
      fallbackTimers.forEach(window.clearTimeout);
    };
  }, [activeCaller, send]);

  // Время звонка отсчитывается от показа и не продлевается касаниями.
  useEffect(() => {
    if (!callerId) return;
    const ringTimer = window.setTimeout(decline, latest.current.timing.ring);
    return () => window.clearTimeout(ringTimer);
  }, [callerId, decline, timing.ring]);

  // На второй ступени подсказка ждёт после последнего касания и выбирает первый непрочитанный слог.
  useEffect(() => {
    const scheduledCall = incomingRef.current;
    if (!callerId || !scheduledCall || latest.current.step <= 0 || hasReadEverySyllable(scheduledCall)) return;
    const hintTimer = window.setTimeout(() => {
      const current = incomingRef.current;
      if (!current || current.caller.contact.id !== callerId || hasReadEverySyllable(current)) return;
      const index = current.caller.syllables.findIndex((_, syllable) => !current.readSyllables.includes(syllable));
      const syllable = current.caller.syllables[index];
      send({ type: 'hint', syllable: index });
      if (syllable) void latest.current.audio.play(syllable.clipId, { channel: 'voice' });
    }, latest.current.timing.hint);
    return () => {
      window.clearTimeout(hintTimer);
    };
  }, [callerId, activityVersion, incoming?.readSyllables.length, send, step, timing.hint]);

  // Автозвонок откладывается, пока вкладка скрыта, и проверяет занятость у самой границы.
  useEffect(() => {
    const startedAt = sessionStartedAt.current;
    if (!canRing || callerId || !visible || startedAt === null) return;
    const nextAt = Math.max(startedAt + timing.cooldown, lastOfferAt.current + timing.cooldown);
    const timer = window.setTimeout(
      () => {
        if (latest.current.canRing && document.visibilityState === 'visible') offerRef.current();
      },
      Math.max(0, nextAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [canRing, callerId, timing.cooldown, visible]);

  useEffect(() => {
    const updateVisibility = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useEffect(
    () => () => {
      latest.current.audio.stop('loop');
      latest.current.audio.stop('voice');
    },
    [],
  );

  return { call, accept, decline, tapSyllable, offer };
}
