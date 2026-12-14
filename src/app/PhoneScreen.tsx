// Телефон: режимы «Номер» и «Буквы», входящие и исходящие звонки.
import { useEffect, useMemo, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useAudio } from '../audio';
import { incomingCallers, pack, type Contact } from '../content';
import {
  CallButton,
  ContactCard,
  ContactGrid,
  IncomingCallScreen,
  InCallScreen,
  Keypad,
  ModeSwitch,
  NumberDisplay,
  OutgoingCallScreen,
  PhoneFrame,
  type Mood,
  type Species,
} from '../ui';
import { targetNumber, type Env, type HomeState, type TalkingState } from './call/machine';
import { useCallFlow, type Timing } from './call/useCallFlow';
import { useIncomingFlow, type IncomingTiming } from './incoming/useIncomingFlow';
import { LettersMode } from './LettersMode';
import { defaultSettings, ladderSizes, type Settings } from './parent/settings';
import { recordDial, recordIncoming, recordRead, recordSyllable, type Progress } from './progress';
import type { ReadingTiming } from './reading/useReadingFlow';
import styles from './PhoneScreen.module.css';

const characters = new Map(pack.characters.map((c) => [c.id, c]));
const callers = incomingCallers(pack);
const look = (contact: Contact) => {
  const character = characters.get(contact.character)!;
  return { species: character.species as Species, name: character.name };
};

export function PhoneScreen({
  progress,
  updateProgress,
  settings = defaultSettings,
  battery,
  onSessionEnd,
  timing,
  readingTiming,
  incomingTiming,
}: {
  progress: Progress;
  updateProgress: Dispatch<SetStateAction<Progress>>;
  settings?: Settings;
  battery?: number;
  onSessionEnd?: () => void;
  timing?: Timing;
  readingTiming?: ReadingTiming;
  incomingTiming?: Partial<IncomingTiming>;
}) {
  const audio = useAudio();
  const mode = settings[progress.mode] ? progress.mode : settings.digits ? 'digits' : 'letters';
  const expired = battery === 0;
  const steps = pack.ladders.dialing;
  const step = steps[settings.dialingStep ?? Math.min(progress.dialing.step, steps.length - 1)]!;
  const incomingStep = settings.incomingStep ?? progress.incoming.step;
  const env = useMemo<Env>(
    () => ({ contacts: pack.contacts, step, pick: (n) => Math.floor(Math.random() * n) }),
    [step],
  );
  const { state, dispatch } = useCallFlow({
    audio,
    env,
    timing,
    onDialed: (clean) => {
      if (settings.dialingStep === null) updateProgress((p) => recordDial(p, clean, steps.length));
    },
  });
  const incoming = useIncomingFlow({
    audio,
    callers,
    step: incomingStep,
    canRing:
      !expired && settings.incoming && mode === 'digits' && state.phase === 'home' && !state.selected && !state.free,
    onAccept: (id) => dispatch({ type: 'answerIncoming', id }),
    onComplete: (clean) => {
      if (settings.incomingStep === null) updateProgress((p) => recordIncoming(p, clean));
    },
    timing: incomingTiming,
  });

  // Доигрываем разговор, который уже начался. С главного экрана и входящего переходим сразу.
  const ending = expired && state.phase === 'home';
  useEffect(() => {
    if (ending) onSessionEnd?.();
  }, [ending, onSessionEnd]);
  if (ending) return null;

  const modeSwitch = settings.digits && settings.letters && (
    <ModeSwitch
      mode={mode}
      onToggle={() => updateProgress((p) => ({ ...p, mode: mode === 'digits' ? 'letters' : 'digits' }))}
    />
  );
  let call: ReactNode = null;
  if (state.phase !== 'home') {
    call = <CallView state={state} step={step} mode={mode} battery={battery} dispatch={dispatch} />;
  } else if (incoming.call) {
    const { caller, activeSyllable } = incoming.call;
    call = (
      <IncomingCallScreen
        species={look(caller.contact).species}
        syllables={caller.syllables.map((syllable) => syllable.text)}
        activeSyllable={activeSyllable}
        battery={battery}
        onAccept={incoming.accept}
        onDecline={incoming.decline}
        onSyllable={incomingStep > 0 ? incoming.tapSyllable : undefined}
      />
    );
  }

  if (mode === 'letters') {
    // Режим «Буквы» остаётся смонтированным во время звонка, чтобы не потерять задание.
    return (
      <>
        <div className={styles.layer} hidden={call !== null}>
          <LettersMode
            step={settings.readingStep ?? progress.reading.step}
            battery={battery}
            inCall={call !== null}
            onBetweenItems={settings.incoming && !expired ? incoming.offer : undefined}
            onRead={(clean) => {
              if (settings.readingStep === null) updateProgress((p) => recordRead(p, clean, ladderSizes.reading));
            }}
            onSyllableActivity={(syllable, activity) => updateProgress((p) => recordSyllable(p, syllable, activity))}
            onCall={(id) => dispatch({ type: 'dial', id })}
            modeSwitch={modeSwitch}
            timing={readingTiming}
          />
        </div>
        {call}
      </>
    );
  }
  if (call !== null || state.phase !== 'home') return call;
  return <Home state={state} env={env} battery={battery} dispatch={dispatch} modeSwitch={modeSwitch} />;
}

type CallFlow = ReturnType<typeof useCallFlow>;

function CallView({
  state,
  step,
  mode,
  battery,
  dispatch,
}: {
  state: Exclude<CallFlow['state'], HomeState>;
  step: Env['step'];
  mode: Progress['mode'];
  battery?: number;
  dispatch: CallFlow['dispatch'];
}) {
  const hangUp = () => dispatch({ type: 'hangUp' });
  const { callee } = state;
  if (callee.kind === 'unknown') {
    return (
      <OutgoingCallScreen
        number={callee.number}
        answered={state.phase === 'talking'}
        battery={battery}
        onHangUp={hangUp}
      />
    );
  }
  const contact = pack.contacts.find((c) => c.id === callee.id)!;
  const { species, name } = look(contact);

  if (state.phase === 'ringing') {
    const caption = mode === 'letters' ? contact.word : targetNumber(contact, step);
    return <OutgoingCallScreen species={species} name={name} caption={caption} battery={battery} onHangUp={hangUp} />;
  }

  const prompting = state.script[state.index]!.kind === 'prompt';
  const act = () => dispatch({ type: 'action' });
  return (
    <InCallScreen
      species={species}
      name={name}
      battery={battery}
      mood={moodOf(state)}
      action={
        state.action === 'wave' && prompting ? (
          <CallButton variant="wave" label="Помахать" size="large" attention={state.waiting} onPress={act} />
        ) : undefined
      }
      onCharacterPress={state.action === 'tap' && prompting ? act : undefined}
      onHangUp={hangUp}
    />
  );
}

function moodOf(state: TalkingState): Mood {
  if (state.acted) return 'waving';
  return state.waiting ? 'idle' : 'talking';
}

function Home({
  state,
  env,
  battery,
  dispatch,
  modeSwitch,
}: {
  state: HomeState;
  env: Env;
  battery?: number;
  dispatch: CallFlow['dispatch'];
  modeSwitch: ReactNode;
}) {
  const selected = env.contacts.find((c) => c.id === state.selected);
  const target = selected ? targetNumber(selected, env.step) : null;
  return (
    <PhoneFrame battery={battery}>
      <ContactGrid fit>
        {env.contacts.map((c) => (
          <ContactCard
            key={c.id}
            {...look(c)}
            caption={targetNumber(c, env.step)}
            selected={c.id === state.selected}
            onPress={() => dispatch({ type: 'select', id: c.id })}
          />
        ))}
      </ContactGrid>
      <div className={styles.dialer}>
        <div className={styles.middle} data-testid="dial-area">
          {target ? (
            <NumberDisplay target={target} progress={state.progress} showHint={state.hintShown} />
          ) : state.free ? (
            <NumberDisplay target={state.free} progress={state.free.length} showHint={false} />
          ) : null}
        </div>
        <Keypad
          hint={target && state.hintShown ? (target[state.progress] ?? null) : null}
          onKey={(digit) => dispatch({ type: 'key', digit })}
          corner={modeSwitch}
          call={{ disabled: !state.free, onPress: () => dispatch({ type: 'call' }) }}
          backspace={
            state.free || selected
              ? {
                  label: selected && !state.progress ? 'Отменить выбор' : 'Стереть цифру',
                  onPress: () => dispatch({ type: 'backspace' }),
                }
              : undefined
          }
        />
      </div>
    </PhoneFrame>
  );
}
