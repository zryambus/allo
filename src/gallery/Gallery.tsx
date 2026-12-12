import { useEffect, useState, type ReactNode } from 'react';
import {
  Battery,
  CallButton,
  Character,
  ContactCard,
  ContactGrid,
  DIGIT_LAYOUT,
  InCallScreen,
  IncomingCallScreen,
  Key,
  Keypad,
  MOODS,
  NumberDisplay,
  OutgoingCallScreen,
  PhoneFrame,
  SPECIES,
  SPECIES_NAMES,
} from '../ui';
import { AudioDemo } from './AudioDemo';
import { HomeDemo } from './HomeDemo';

// Все компоненты UI-кита во всех состояниях. Открывается по /ui.html.
// #only=<id> показывает один полноэкранный экран — так удобно смотреть на телефоне и снимать скриншоты.

const LETTERS = ['М', 'А', 'С', 'О', 'Н', 'У', 'Л', 'И', 'Ы'];

const SCREENS: Record<string, { title: string; render: () => ReactNode }> = {
  home: { title: 'Главный экран (интерактивный)', render: () => <HomeDemo /> },
  outgoing: {
    title: 'Гудки',
    render: () => <OutgoingCallScreen species="cat" name="Котик" caption="123" battery={0.8} />,
  },
  incoming: {
    title: 'Входящий: кто звонит?',
    render: () => <IncomingCallScreen species="bear" syllables={['МИ', 'ША']} activeSyllable={0} battery={0.8} />,
  },
  'incoming-revealed': {
    title: 'Входящий: ответили',
    render: () => <IncomingCallScreen species="bear" syllables={['МИ', 'ША']} revealed battery={0.8} />,
  },
  'in-call': {
    title: 'Разговор',
    render: () => (
      <InCallScreen
        species="dog"
        name="Собачка"
        mood="waving"
        battery={0.3}
        action={<CallButton variant="wave" label="Помахать" size="large" />}
      />
    ),
  },
};

function useHash() {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    on(); // хэш мог смениться до подписки

    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export function Gallery() {
  const hash = useHash();
  const only = hash.startsWith('#only=') ? SCREENS[hash.slice(6)] : undefined;
  if (only) return <div className="g-only">{only.render()}</div>;

  return (
    <main className="g-page">
      <h1>Алло! — UI-кит</h1>

      <Section id="audio" title="Звук (аудиодвижок)">
        <AudioDemo />
      </Section>

      <Section id="keys" title="Клавиша">
        <div className="g-row">
          <Item label="цифра">
            <Key label="5" />
          </Item>
          <Item label="подсказка">
            <Key label="5" state="hint" />
          </Item>
          <Item label="приглушена">
            <Key label="5" state="dimmed" />
          </Item>
          <Item label="буква">
            <Key label="М" kind="letter" />
          </Item>
          <Item label="буква, подсказка">
            <Key label="А" kind="letter" state="hint" />
          </Item>
        </div>
      </Section>

      <Section id="keypad" title="Клавиатура: цифры с подсказкой">
        <Keypad keys={DIGIT_LAYOUT} hint="7" dimOthers />
      </Section>

      <Section id="keypad-letters" title="Клавиатура: буквы">
        <Keypad keys={LETTERS} kind="letter" />
      </Section>

      <Section id="number" title="Номер">
        <NumberDisplay target="123" progress={0} />
        <NumberDisplay target="2580" progress={2} />
        <NumberDisplay target="2580" progress={2} showHint={false} />
        <NumberDisplay target="47" progress={2} />
      </Section>

      <Section id="characters" title="Персонажи">
        {MOODS.map((mood) => (
          <div className="g-row" key={mood}>
            {SPECIES.map((s) => (
              <Item key={s} label={`${SPECIES_NAMES[s]} · ${mood}`}>
                <Character species={s} mood={mood} size="96px" />
              </Item>
            ))}
          </div>
        ))}
        <div className="g-row">
          <Item label="скрыт (входящий)">
            <Character species="fox" hidden size="96px" />
          </Item>
        </div>
      </Section>

      <Section id="contacts" title="Контакты">
        <ContactGrid>
          <ContactCard species="cat" name="Котик" caption="1" />
          <ContactCard species="dog" name="Собачка" caption="23" selected />
          <ContactCard species="bear" name="Мишка" caption="456" />
          <ContactCard species="fox" name="Лиса" caption="ЛИ-СА" />
          <ContactCard species="owl" name="Сова" caption="СО-ВА" />
          <ContactCard species="bunny" name="Зайка" />
        </ContactGrid>
      </Section>

      <Section id="buttons" title="Трубки">
        <div className="g-row">
          <Item label="позвонить">
            <CallButton variant="accept" label="Позвонить" />
          </Item>
          <Item label="положить">
            <CallButton variant="hangup" label="Положить трубку" />
          </Item>
          <Item label="ответить (крупная)">
            <CallButton variant="accept" label="Ответить" size="large" attention />
          </Item>
        </div>
      </Section>

      <Section id="battery" title="Батарейка (лимит времени)">
        <div className="g-row">
          {[1, 0.6, 0.35, 0.1].map((l) => (
            <Item key={l} label={`${l * 100}%`}>
              <Battery level={l} />
            </Item>
          ))}
          <Item label="заряжается">
            <Battery level={0.1} charging />
          </Item>
        </div>
      </Section>

      <Section id="frame" title="Корпус телефона">
        <div className="g-screen" style={{ height: 240 }}>
          <PhoneFrame battery={0.7}>
            <p style={{ margin: 'auto', fontSize: 20 }}>Содержимое экрана</p>
          </PhoneFrame>
        </div>
      </Section>

      {Object.entries(SCREENS).map(([id, s]) => (
        <Section key={id} id={`screen-${id}`} title={`Экран: ${s.title}`}>
          <div className="g-links">
            <a href={`#only=${id}`}>Открыть на весь экран</a>
          </div>
          <div className="g-screen">{s.render()}</div>
        </Section>
      ))}
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="g-section" id={id} data-testid={`section-${id}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="g-item">
      {children}
      <span>{label}</span>
    </div>
  );
}
