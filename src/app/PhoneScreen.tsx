// Режим «Позвони по номеру»: главный экран с контактами и клавиатурой, гудки, разговор.
import { useMemo, useState } from 'react';
import { useAudio } from '../audio';
import { pack, type Contact } from '../content';
import {
  CallButton,
  ContactCard,
  ContactGrid,
  InCallScreen,
  Keypad,
  NumberDisplay,
  OutgoingCallScreen,
  PhoneFrame,
  type Mood,
  type Species,
} from '../ui';
import { targetNumber, type Env, type HomeState, type TalkingState } from './call/machine';
import { useCallFlow, type Timing } from './call/useCallFlow';
import { loadProgress, recordDial, saveProgress } from './progress';
import styles from './PhoneScreen.module.css';

const characters = new Map(pack.characters.map((c) => [c.id, c]));
const look = (contact: Contact) => {
  const character = characters.get(contact.character)!;
  return { species: character.species as Species, name: character.name };
};

export function PhoneScreen({ timing }: { timing?: Timing }) {
  const audio = useAudio();
  const [progress, setProgress] = useState(loadProgress);
  const steps = pack.ladders.dialing;
  const step = steps[Math.min(progress.dialing.step, steps.length - 1)]!;
  const env = useMemo<Env>(
    () => ({ contacts: pack.contacts, step, pick: (n) => Math.floor(Math.random() * n) }),
    [step],
  );
  const { state, dispatch } = useCallFlow({
    audio,
    env,
    timing,
    onDialed: (clean) =>
      setProgress((p) => {
        const next = recordDial(p, clean, steps.length);
        saveProgress(next);
        return next;
      }),
  });

  if (state.phase === 'home') return <Home state={state} env={env} dispatch={dispatch} />;

  const contact = pack.contacts.find((c) => c.id === state.callee.id)!;
  const { species, name } = look(contact);
  const hangUp = () => dispatch({ type: 'hangUp' });

  if (state.phase === 'ringing') {
    const caption = state.callee.kind === 'contact' ? targetNumber(contact, step) : undefined;
    return <OutgoingCallScreen species={species} name={name} caption={caption} onHangUp={hangUp} />;
  }

  const prompting = state.script[state.index]!.kind === 'prompt';
  const act = () => dispatch({ type: 'action' });
  return (
    <InCallScreen
      species={species}
      name={name}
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
  dispatch,
}: {
  state: HomeState;
  env: Env;
  dispatch: ReturnType<typeof useCallFlow>['dispatch'];
}) {
  const selected = env.contacts.find((c) => c.id === state.selected);
  const target = selected ? targetNumber(selected, env.step) : null;
  return (
    <PhoneFrame>
      <ContactGrid>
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
      <div className={styles.middle} data-testid="dial-area">
        {target ? (
          <NumberDisplay target={target} progress={state.progress} showHint={state.hintShown} />
        ) : state.free ? (
          <>
            <NumberDisplay target={state.free} progress={state.free.length} showHint={false} />
            <CallButton variant="accept" label="Позвонить" onPress={() => dispatch({ type: 'call' })} />
          </>
        ) : null}
      </div>
      <Keypad
        hint={target && state.hintShown ? (target[state.progress] ?? null) : null}
        onKey={(digit) => dispatch({ type: 'key', digit })}
      />
    </PhoneFrame>
  );
}
