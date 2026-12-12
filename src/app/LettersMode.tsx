// Режим «Буквенный телефон»: найти букву по звуку или слить звуки в слог, протянув букву по «проводу».
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useAudio } from '../audio';
import { pack } from '../content';
import type { SyllableActivity } from './progress';
import { BlendWord, Character, Keypad, PhoneFrame, type Species } from '../ui';
import { itemsOf, type BlendState, type ReadingEnv } from './reading/machine';
import { useReadingFlow, type ReadingTiming } from './reading/useReadingFlow';
import styles from './LettersMode.module.css';

export interface LettersModeProps {
  /** Номер ступени чтения из pack.ladders.reading. */
  step: number;
  /** Идёт звонок (экран режима скрыт, но его состояние сохраняется). */
  inCall: boolean;
  onBetweenItems?: () => boolean;
  onRead: (clean: boolean) => void;
  onSyllableActivity?: (syllable: string, activity: SyllableActivity) => void;
  onCall: (contactId: string) => void;
  /** Переключатель режима для угла клавиатуры / низа экрана. */
  modeSwitch: ReactNode;
  timing?: ReadingTiming;
  battery?: number;
}

/** Ступени до этой включительно — с образцом слияния (звуки, пары гласных, слоги). */
const DEMO_UNTIL = 2;

export function LettersMode({
  step,
  inCall,
  onBetweenItems,
  onRead,
  onSyllableActivity,
  onCall,
  modeSwitch,
  timing,
  battery,
}: LettersModeProps) {
  const audio = useAudio();
  const ladder = pack.ladders.reading;
  const index = Math.min(step, ladder.length - 1);
  const env = useMemo<ReadingEnv>(() => ({ pack, step: ladder[index]!, demo: index <= DEMO_UNTIL }), [ladder, index]);
  const { state, dispatch, autoProgress } = useReadingFlow({
    audio,
    env,
    onRead,
    onSyllableActivity,
    onCall,
    onBetweenItems,
    inCall,
    timing,
  });

  // Звонок закончился — следующее задание.
  const wasInCall = useRef(inCall);
  useEffect(() => {
    if (wasInCall.current && !inCall) dispatch({ type: 'next' });
    wasInCall.current = inCall;
  }, [inCall, dispatch]);

  if (state.phase === 'find') {
    // Буквенная клавиатура из букв ступени: 3 в ряд, последняя ячейка — переключатель режима.
    const letters = itemsOf(env.step);
    const keys = [...letters, ...Array<null>(3 - (letters.length % 3 || 3) + 1).fill(null)];
    return (
      <PhoneFrame battery={battery}>
        <div className={styles.middle} />
        <Keypad
          keys={keys}
          kind="letter"
          hint={state.hint ? state.letter : null}
          onKey={(char) => dispatch({ type: 'letterKey', char })}
          corner={modeSwitch}
        />
      </PhoneFrame>
    );
  }

  return (
    <PhoneFrame battery={battery}>
      <div className={styles.picture}>
        <WordPicture state={state} />
      </div>
      <div className={styles.word} data-testid="blend-area">
        <BlendWord
          syllables={state.syllables}
          merged={shownMerged(state)}
          active={activeOf(state)}
          autoProgress={autoProgress}
          hint={state.hint}
          onLetter={(syllable, letter) => dispatch({ type: 'tapLetter', syllable, letter })}
          onDragStart={() => dispatch({ type: 'dragStart' })}
          onDragCancel={() => dispatch({ type: 'dragCancel' })}
          onMerge={() => dispatch({ type: 'merge' })}
        />
      </div>
      <div className={styles.bottom}>{modeSwitch}</div>
    </PhoneFrame>
  );
}

/** Слитым показывается и слог, который сейчас звучит чётко (после слияния или образца). */
function shownMerged(state: BlendState): number {
  return state.merged + (state.stage === 'say' || state.stage === 'demoSay' ? 1 : 0);
}

/** Активный слог: тянуть можно только когда ждём ребёнка или идёт показ. */
function activeOf(state: BlendState): number | null {
  const movable = ['ready', 'dragging', 'demo', 'auto'].includes(state.stage);
  return movable && state.merged < state.syllables.length ? state.merged : null;
}

const characters = new Map(pack.characters.map((c) => [c.id, c]));

/** Если слово — имя контакта, над ним силуэт персонажа; прочитали — персонаж открывается. */
function WordPicture({ state }: { state: BlendState }) {
  const contact = state.word ? pack.contacts.find((c) => c.word === state.word) : undefined;
  if (!contact) return null;
  const species = characters.get(contact.character)!.species as Species;
  const read = state.merged >= state.syllables.length;
  return <Character species={species} hidden={!read} mood={read ? 'waving' : 'idle'} size="min(36vw, 160px)" />;
}
