// Автомат режима «Позвони по номеру»: главный экран (выбор контакта и набор) → гудки → разговор → главный.
// Чистая функция без React, таймеров и звука: возвращает новое состояние и список эффектов,
// которые исполняет useCallFlow (звук — сразу в обработчике касания, это важно для iOS).
import { clipId, numberAt, type Contact, type DialingStep, type LineKind } from '../../content';

/** Максимальная длина номера при свободном наборе. */
export const FREE_MAX = 7;

export interface Env {
  contacts: readonly Contact[];
  step: DialingStep;
  /** Случайный индекс 0…n−1 (в тестах — предсказуемый). */
  pick: (n: number) => number;
}

export type Callee = { kind: 'contact'; id: string } | { kind: 'unknown'; number: string };

export type ActionKind = Contact['lines']['actions'][number]['kind'];

export interface Line {
  clip: string;
  /** prompt — после реплики ждём действия ребёнка. */
  kind: 'say' | 'prompt';
}

export interface HomeState {
  phase: 'home';
  /** Выбранный контакт, чей номер набираем. */
  selected: string | null;
  /** Сколько цифр номера уже набрано. */
  progress: number;
  /** Подсвечена ли следующая цифра. */
  hintShown: boolean;
  /** Понадобилась ли подсказка (ошибка или пауза) — тогда звонок не идёт в зачёт ступени. */
  usedHint: boolean;
  /** Свободный набор, когда контакт не выбран. */
  free: string;
}

export interface RingingState {
  phase: 'ringing';
  callee: Callee;
}

export interface TalkingState {
  phase: 'talking';
  callee: Callee;
  script: Line[];
  index: number;
  /** Номер текущего проигрывания: окончание старой реплики не должно двигать сценарий. */
  seq: number;
  /** Реплика-просьба сказана, ждём действия. */
  waiting: boolean;
  /** Сколько раз повторили просьбу. */
  retries: number;
  /** Ребёнок выполнил действие (персонаж машет в ответ). */
  acted: boolean;
  action: ActionKind | null;
}

export type State = HomeState | RingingState | TalkingState;

export type Event =
  | { type: 'select'; id: string }
  | { type: 'key'; digit: string }
  | { type: 'backspace' }
  /** Ребёнок долго не нажимает — показать подсказку. */
  | { type: 'pause' }
  /** Зелёная трубка после свободного набора. */
  | { type: 'call' }
  /** Звонок контакту без набора (например, прочитали его имя в режиме «Буквы»). */
  | { type: 'dial'; id: string }
  /** Ответ на входящий: сразу начать разговор. */
  | { type: 'answerIncoming'; id: string }
  | { type: 'ringDone' }
  | { type: 'lineEnded'; seq: number }
  | { type: 'action' }
  /** Ребёнок не выполнил действие за отведённое время. */
  | { type: 'waitTimeout' }
  | { type: 'hangUp' };

export type Effect =
  | { kind: 'dtmf'; digit: string }
  /** Голосом: прерывает предыдущую фразу. */
  | { kind: 'say'; clip: string }
  | { kind: 'fx'; clip: string }
  /** Реплика разговора: по окончании — событие lineEnded с этим seq. */
  | { kind: 'line'; clip: string; seq: number }
  | { kind: 'ring' }
  | { kind: 'stopRing' }
  | { kind: 'stopAll' }
  /** Номер набран: clean — без ошибок и подсказок после паузы (для лестницы сложности). */
  | { kind: 'dialed'; clean: boolean };

export interface Result {
  state: State;
  effects: Effect[];
}

export const initialState: HomeState = home();

function home(): HomeState {
  return { phase: 'home', selected: null, progress: 0, hintShown: false, usedHint: false, free: '' };
}

export function targetNumber(contact: Contact, step: DialingStep): string {
  return numberAt(contact, step.length);
}

export function reduce(state: State, event: Event, env: Env): Result {
  switch (state.phase) {
    case 'home':
      return reduceHome(state, event, env);
    case 'ringing':
      return reduceRinging(state, event, env);
    case 'talking':
      return reduceTalking(state, event);
  }
}

function reduceHome(state: HomeState, event: Event, env: Env): Result {
  const contact = env.contacts.find((c) => c.id === state.selected);
  switch (event.type) {
    case 'select': {
      if (!env.contacts.some((c) => c.id === event.id)) return { state, effects: [] };
      return {
        state: { ...home(), selected: event.id, hintShown: env.step.hint === 'always' },
        effects: [{ kind: 'say', clip: clipId.phrase(`call-${event.id}`) }],
      };
    }
    case 'backspace': {
      if (!state.selected && !state.free) return { state, effects: [] };
      const effects: Effect[] = [{ kind: 'stopAll' }];
      if (state.free) return { state: { ...state, free: state.free.slice(0, -1) }, effects };
      if (!state.progress) return { state: home(), effects };
      return {
        state: { ...state, progress: state.progress - 1, hintShown: env.step.hint === 'always' },
        effects,
      };
    }
    case 'key': {
      const press: Effect[] = [{ kind: 'dtmf', digit: event.digit }];
      if (!contact) {
        if (state.free.length >= FREE_MAX) return { state, effects: [] };
        const free = state.free + event.digit;
        // Звёздочка и решётка звучат только тоном.
        if (event.digit !== '*' && event.digit !== '#') press.push({ kind: 'say', clip: clipId.digit(event.digit) });
        return { state: { ...state, free }, effects: press };
      }
      const target = targetNumber(contact, env.step);
      if (event.digit !== target[state.progress]) {
        // Мягко: нейтральный звук и подсказка, без «неправильно».
        return {
          state: { ...state, hintShown: true, usedHint: true },
          effects: [...press, { kind: 'fx', clip: 'fx:wrong' }],
        };
      }
      const progress = state.progress + 1;
      const effects: Effect[] = [...press, { kind: 'say', clip: clipId.digit(event.digit) }];
      if (progress < target.length) {
        return { state: { ...state, progress, hintShown: env.step.hint === 'always' }, effects };
      }
      return {
        state: { phase: 'ringing', callee: { kind: 'contact', id: contact.id } },
        effects: [...effects, { kind: 'dialed', clean: !state.usedHint }, { kind: 'ring' }],
      };
    }
    case 'dial':
      if (!env.contacts.some((c) => c.id === event.id)) return { state, effects: [] };
      return { state: { phase: 'ringing', callee: { kind: 'contact', id: event.id } }, effects: [{ kind: 'ring' }] };
    case 'answerIncoming': {
      if (!env.contacts.some((c) => c.id === event.id)) return { state, effects: [] };
      const talking = startTalking({ kind: 'contact', id: event.id }, env);
      return { state: talking, effects: [lineEffect(talking)] };
    }
    case 'pause':
      if (!contact || state.hintShown) return { state, effects: [] };
      return { state: { ...state, hintShown: true, usedHint: true }, effects: [] };
    case 'call': {
      if (contact || !state.free) return { state, effects: [] };
      const match = env.contacts.find((c) => targetNumber(c, env.step) === state.free);
      const callee: Callee = match ? { kind: 'contact', id: match.id } : { kind: 'unknown', number: state.free };
      return { state: { phase: 'ringing', callee }, effects: [{ kind: 'ring' }] };
    }
    default:
      return { state, effects: [] };
  }
}

function endCall(callee: Callee): Result {
  const state = callee.kind === 'unknown' ? { ...home(), free: callee.number } : home();
  return { state, effects: [{ kind: 'stopAll' }] };
}

function reduceRinging(state: RingingState, event: Event, env: Env): Result {
  switch (event.type) {
    case 'ringDone': {
      const talking = startTalking(state.callee, env);
      return { state: talking, effects: [{ kind: 'stopRing' }, lineEffect(talking)] };
    }
    case 'hangUp':
      return endCall(state.callee);
    default:
      return { state, effects: [] };
  }
}

function startTalking(callee: Callee, env: Env): TalkingState {
  const base = { phase: 'talking' as const, callee, index: 0, seq: 1, waiting: false, retries: 0, acted: false };
  if (callee.kind === 'unknown') {
    return { ...base, script: [{ clip: clipId.phrase('number-not-found'), kind: 'say' }], action: null };
  }
  const contact = env.contacts.find((c) => c.id === callee.id)!;
  const { greeting, chat, praise, goodbye, actions } = contact.lines;
  const variant = (kind: LineKind, n: number) => clipId.line(contact.id, kind, env.pick(n));
  const actionIndex = env.pick(actions.length);
  return {
    ...base,
    script: [
      { clip: variant('greeting', greeting.length), kind: 'say' },
      ...(chat.length ? [{ clip: variant('chat', chat.length), kind: 'say' as const }] : []),
      { clip: clipId.line(contact.id, 'action', actionIndex), kind: 'prompt' },
      { clip: variant('praise', praise.length), kind: 'say' },
      { clip: variant('goodbye', goodbye.length), kind: 'say' },
    ],
    action: actions[actionIndex]!.kind,
  };
}

function lineEffect(state: TalkingState): Effect {
  return { kind: 'line', clip: state.script[state.index]!.clip, seq: state.seq };
}

/** Перейти к реплике index (или закончить разговор, если реплик больше нет). */
function goTo(state: TalkingState, index: number, patch: Partial<TalkingState> = {}): Result {
  if (index >= state.script.length) return endCall(state.callee);
  const next: TalkingState = { ...state, ...patch, index, seq: state.seq + 1, waiting: false };
  return { state: next, effects: [lineEffect(next)] };
}

function reduceTalking(state: TalkingState, event: Event): Result {
  switch (event.type) {
    case 'lineEnded': {
      if (event.seq !== state.seq || state.waiting) return { state, effects: [] };
      if (state.script[state.index]!.kind === 'prompt') return { state: { ...state, waiting: true }, effects: [] };
      return goTo(state, state.index + 1);
    }
    case 'action':
      // Нажать можно и пока персонаж ещё договаривает просьбу.
      if (state.script[state.index]!.kind !== 'prompt') return { state, effects: [] };
      return goTo(state, state.index + 1, { acted: true });
    case 'waitTimeout': {
      if (!state.waiting) return { state, effects: [] };
      // Один раз повторяем просьбу, потом без похвалы переходим к прощанию.
      if (state.retries < 1) return goTo(state, state.index, { retries: state.retries + 1 });
      return goTo(state, state.index + 2);
    }
    case 'hangUp':
      return endCall(state.callee);
    default:
      return { state, effects: [] };
  }
}
