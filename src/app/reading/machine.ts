// Автомат режима «Буквенный телефон». Как и автомат звонка — чистая функция:
// состояние + событие → новое состояние + эффекты (звук, звонок контакту, учёт прогресса).
//
// Ступень «звуки»: голос говорит «Найди букву… ммм», ребёнок нажимает букву на буквенной клавиатуре.
// Остальные ступени — слияние: буквы слога соединены «проводом», ребёнок тянет согласную к гласной,
// звучит протяжное слияние, затем чёткий слог; после всех слогов — слово целиком и, если это имя
// контакта, звонок ему. На первых ступенях игра сначала сама показывает образец.
import { clipId, type Pack, type ReadingStep } from '../../content';
import type { SyllableActivity } from '../progress';

export interface ReadingEnv {
  pack: Pack;
  step: ReadingStep;
  /** Показывать ли образец перед ходом ребёнка (первые ступени). */
  demo: boolean;
}

/** Строка для озвучки: несколько клипов подряд одной фразой. */
export type Clips = string[];

export interface FindState {
  phase: 'find';
  cursor: number;
  letter: string;
  stage: 'intro' | 'ready' | 'answer' | 'praise';
  hint: boolean;
  usedHelp: boolean;
  seq: number;
}

export type BlendStage =
  /** Вступительная фраза. */
  | 'intro'
  /** Игра сама тянет букву (образец): звучит слияние. */
  | 'demo'
  /** Образец: чёткий слог. */
  | 'demoSay'
  /** «Теперь ты!» */
  | 'yourTurn'
  /** Ждём, что ребёнок потянет букву. */
  | 'ready'
  /** Палец тянет букву, звучит слияние. */
  | 'dragging'
  /** После долгой паузы буква «едет» сама. */
  | 'auto'
  /** Слог слит — звучит чётко. */
  | 'say'
  /** Всё слово целиком. */
  | 'word'
  | 'praise'
  /** Звонок контакту, чьё имя прочитали; ждём его окончания. */
  | 'calling';

export interface BlendState {
  phase: 'blend';
  cursor: number;
  syllables: string[];
  /** Слово, если читаем слово (а не отдельный слог). */
  word: string | null;
  merged: number;
  stage: BlendStage;
  hint: boolean;
  /** Сколько раз подряд истекло ожидание (1 — подсказка, 2 — автослияние). */
  pauses: number;
  usedHelp: boolean;
  seq: number;
}

export type ReadingState = FindState | BlendState;

export type ReadingEvent =
  | { type: 'letterKey'; char: string }
  | { type: 'tapLetter'; syllable: number; letter: number }
  | { type: 'dragStart' }
  | { type: 'dragCancel' }
  | { type: 'merge' }
  | { type: 'pause' }
  | { type: 'lineEnded'; seq: number }
  /** Звонок контакту закончился — следующее задание. */
  | { type: 'next' };

export type ReadingEffect =
  | { kind: 'say'; clip: string }
  | { kind: 'stopVoice' }
  | { kind: 'line'; clips: Clips; seq: number }
  | { kind: 'call'; contactId: string }
  /** Задание выполнено: clean — без подсказок и автослияния. */
  | { kind: 'read'; clean: boolean }
  | { kind: 'syllableActivity'; syllable: string; activity: SyllableActivity };

export interface ReadingResult {
  state: ReadingState;
  effects: ReadingEffect[];
}

/** Задания ступени: буквы, слоги или слова. */
export function itemsOf(step: ReadingStep): string[] {
  switch (step.kind) {
    case 'sounds':
      return step.letters;
    case 'vowel-pairs':
    case 'syllables':
      return step.syllables;
    case 'words':
      return step.words;
  }
}

/** Начать задание с номером cursor (по кругу). Возвращает состояние и эффекты вступления. */
export function startItem(env: ReadingEnv, cursor: number, seq = 0): ReadingResult {
  const items = itemsOf(env.step);
  const index = ((cursor % items.length) + items.length) % items.length;
  const item = items[index]!;
  const nextSeq = seq + 1;
  if (env.step.kind === 'sounds') {
    const state: FindState = {
      phase: 'find',
      cursor: index,
      letter: item,
      stage: 'intro',
      hint: false,
      usedHelp: false,
      seq: nextSeq,
    };
    return { state, effects: [line(state.seq, clipId.phrase('find-letter'), clipId.sound(item))] };
  }
  const word = env.step.kind === 'words' ? env.pack.words.find((w) => w.text === item)! : null;
  const state: BlendState = {
    phase: 'blend',
    cursor: index,
    syllables: word ? word.syllables : [item],
    word: word ? word.text : null,
    merged: 0,
    stage: 'intro',
    hint: false,
    pauses: 0,
    usedHelp: false,
    seq: nextSeq,
  };
  return { state, effects: [line(state.seq, clipId.phrase(env.demo ? 'listen' : 'lets-read'))] };
}

function line(seq: number, ...clips: string[]): ReadingEffect {
  return { kind: 'line', clips, seq };
}

export function reduceReading(state: ReadingState, event: ReadingEvent, env: ReadingEnv): ReadingResult {
  return state.phase === 'find' ? reduceFind(state, event, env) : reduceBlend(state, event, env);
}

const same = (state: ReadingState): ReadingResult => ({ state, effects: [] });

/** У каких букв есть свой звук (у взрывных — нет). */
function soundOf(env: ReadingEnv, char: string): string | null {
  const letter = env.pack.letters.find((l) => l.char === char);
  return letter && letter.kind !== 'plosive' ? clipId.sound(char) : null;
}

function reduceFind(state: FindState, event: ReadingEvent, env: ReadingEnv): ReadingResult {
  switch (event.type) {
    case 'letterKey': {
      if (state.stage === 'answer' || state.stage === 'praise') return same(state);
      if (event.char === state.letter) {
        const next: FindState = { ...state, stage: 'answer', hint: false, seq: state.seq + 1 };
        return { state: next, effects: [line(next.seq, clipId.sound(state.letter))] };
      }
      // Нажатая буква звучит своим звуком — это тоже урок; правильная подсвечивается.
      const sound = soundOf(env, event.char);
      return {
        state: { ...state, hint: true, usedHelp: true },
        effects: sound ? [{ kind: 'say', clip: sound }] : [],
      };
    }
    case 'pause':
      if (state.stage !== 'ready' || state.hint) return same(state);
      // Напоминаем звук и подсвечиваем букву.
      return {
        state: { ...state, hint: true, usedHelp: true },
        effects: [{ kind: 'say', clip: clipId.sound(state.letter) }],
      };
    case 'lineEnded': {
      if (event.seq !== state.seq) return same(state);
      if (state.stage === 'intro') return same({ ...state, stage: 'ready' });
      if (state.stage === 'answer') {
        const next: FindState = { ...state, stage: 'praise', seq: state.seq + 1 };
        return { state: next, effects: [line(next.seq, clipId.phrase('well-done'))] };
      }
      if (state.stage === 'praise') return finish(state, env);
      return same(state);
    }
    default:
      return same(state);
  }
}

function finish(state: ReadingState, env: ReadingEnv): ReadingResult {
  const next = startItem(env, state.cursor + 1, state.seq);
  return { state: next.state, effects: [{ kind: 'read', clean: !state.usedHelp }, ...next.effects] };
}

/** Клип протяжного слияния слога, если он есть (у взрывных и СГС — нет). */
function blendClip(env: ReadingEnv, syllable: string): string | null {
  return env.pack.syllables.find((s) => s.text === syllable)?.blend ? clipId.blend(syllable) : null;
}

/** Клип чёткого слога; односложное слово без такого слога (КОТ) читается как слово. */
function syllableClip(env: ReadingEnv, syllable: string): string {
  return env.pack.syllables.some((s) => s.text === syllable) ? clipId.syllable(syllable) : clipId.word(syllable);
}

function reduceBlend(state: BlendState, event: ReadingEvent, env: ReadingEnv): ReadingResult {
  const active = state.syllables[state.merged];
  const step = (stage: BlendStage, ...clips: string[]): ReadingResult => {
    const next: BlendState = { ...state, stage, seq: state.seq + 1 };
    return { state: next, effects: clips.length ? [line(next.seq, ...clips)] : [] };
  };
  // Слияние активного слога: протяжный звук (если есть) и анимация, затем чёткий слог.
  const slide = (stage: 'demo' | 'auto'): ReadingResult => {
    const clip = active ? blendClip(env, active) : null;
    // Без протяжного клипа (взрывные, СГС) реплика пустая: анимация идёт, hook ждёт silentLine.
    const next: BlendState = { ...state, stage, seq: state.seq + 1 };
    return { state: next, effects: [line(next.seq, ...(clip ? [clip] : []))] };
  };

  switch (event.type) {
    case 'tapLetter': {
      const char = state.syllables[event.syllable]?.[event.letter];
      const sound = char ? soundOf(env, char) : null;
      if (!sound || state.stage === 'dragging') return same(state);
      return { state, effects: [{ kind: 'say', clip: sound }] };
    }
    case 'dragStart': {
      if (state.stage !== 'ready' || !active) return same(state);
      const clip = blendClip(env, active);
      return {
        state: { ...state, stage: 'dragging', hint: false, pauses: 0 },
        effects: clip ? [{ kind: 'say', clip }] : [],
      };
    }
    case 'dragCancel':
      if (state.stage !== 'dragging') return same(state);
      return { state: { ...state, stage: 'ready' }, effects: [{ kind: 'stopVoice' }] };
    case 'merge':
      if ((state.stage !== 'dragging' && state.stage !== 'ready') || !active) return same(state);
      return {
        ...step('say', syllableClip(env, active)),
        effects: [
          { kind: 'syllableActivity', syllable: active, activity: 'merged' },
          line(state.seq + 1, syllableClip(env, active)),
        ],
      };
    case 'pause': {
      if (state.stage !== 'ready') return same(state);
      if (state.pauses === 0) {
        return {
          state: { ...state, hint: true, pauses: 1 },
          effects: [
            { kind: 'syllableActivity', syllable: active!, activity: 'hints' },
            { kind: 'say', clip: clipId.sound(active!) },
          ],
        };
      }
      const automatic = slideHelped(slide('auto'));
      return {
        ...automatic,
        effects: [{ kind: 'syllableActivity', syllable: active!, activity: 'automatic' }, ...automatic.effects],
      };
    }
    case 'lineEnded': {
      if (event.seq !== state.seq) return same(state);
      switch (state.stage) {
        case 'intro':
          return env.demo ? slide('demo') : same({ ...state, stage: 'ready' });
        case 'demo':
          return step('demoSay', syllableClip(env, active!));
        case 'demoSay':
          return step('yourTurn', clipId.phrase('your-turn'));
        case 'yourTurn':
          return same({ ...state, stage: 'ready' });
        case 'auto':
          return step('say', syllableClip(env, active!));
        case 'say': {
          const merged = state.merged + 1;
          if (merged < state.syllables.length)
            return same({ ...state, merged, stage: 'ready', hint: false, pauses: 0 });
          const done = { ...state, merged };
          // Многосложное слово звучит целиком; односложное уже прозвучало как слог.
          if (state.word && state.syllables.length > 1) {
            const next: BlendState = { ...done, stage: 'word', seq: state.seq + 1 };
            return { state: next, effects: [line(next.seq, clipId.word(state.word))] };
          }
          return afterWord(done, env);
        }
        case 'word':
          return afterWord(state, env);
        case 'praise':
          return finish(state, env);
        default:
          return same(state);
      }
    }
    case 'next':
      // Прогресс уже учтён, когда слово прочитали.
      return state.stage === 'calling' ? startItem(env, state.cursor + 1, state.seq) : same(state);
    default:
      return same(state);
  }
}

function slideHelped(result: ReadingResult): ReadingResult {
  return { ...result, state: { ...(result.state as BlendState), usedHelp: true, hint: false } };
}

/** Слово прочитано: имя контакта — звонок ему, иначе — похвала и следующее задание. */
function afterWord(state: BlendState, env: ReadingEnv): ReadingResult {
  const contact = state.word ? env.pack.contacts.find((c) => c.word === state.word) : undefined;
  if (contact) {
    return {
      state: { ...state, stage: 'calling', seq: state.seq + 1 },
      effects: [
        { kind: 'read', clean: !state.usedHelp },
        { kind: 'call', contactId: contact.id },
      ],
    };
  }
  const next: BlendState = { ...state, stage: 'praise', seq: state.seq + 1 };
  return { state: next, effects: [line(next.seq, clipId.phrase('well-done'))] };
}
