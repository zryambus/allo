import { useState } from 'react';
import { ContactCard, ContactGrid, Keypad, NumberDisplay, OutgoingCallScreen, PhoneFrame, type Species } from '../ui';

// Черновик главного экрана для проверки, что компоненты складываются в телефон.
// Настоящий экран режима «Номер» — src/app/PhoneScreen.tsx.
const CONTACTS: { species: Species; name: string; number: string }[] = [
  { species: 'cat', name: 'Котик', number: '1' },
  { species: 'dog', name: 'Собачка', number: '23' },
  { species: 'bear', name: 'Мишка', number: '456' },
];

export function HomeDemo() {
  const [selected, setSelected] = useState(0);
  const [progress, setProgress] = useState(0);
  const contact = CONTACTS[selected]!;
  const done = progress >= contact.number.length;

  if (done) {
    return (
      <OutgoingCallScreen
        species={contact.species}
        name={contact.name}
        caption={contact.number}
        battery={0.8}
        onHangUp={() => setProgress(0)}
      />
    );
  }

  return (
    <PhoneFrame battery={0.8}>
      <ContactGrid>
        {CONTACTS.map((c, i) => (
          <ContactCard
            key={c.name}
            species={c.species}
            name={c.name}
            selected={i === selected}
            onPress={() => {
              setSelected(i);
              setProgress(0);
            }}
          />
        ))}
      </ContactGrid>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NumberDisplay target={contact.number} progress={progress} />
      </div>
      <Keypad
        call={{ disabled: true }}
        backspace={
          progress ? { label: 'Стереть цифру', onPress: () => setProgress((p) => Math.max(0, p - 1)) } : undefined
        }
        hint={contact.number[progress] ?? null}
        onKey={(k) => {
          if (k === contact.number[progress]) setProgress((p) => p + 1);
        }}
      />
    </PhoneFrame>
  );
}
