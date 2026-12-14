import { describe, expect, it } from 'vitest';
import { pack } from '../../content';
import { initialProgress, recordDial, STREAK_TO_ADVANCE } from '../progress';
import { FREE_MAX, initialState, reduce, type Effect, type Env, type Event, type State } from './machine';

const env = (length: number, hint: 'always' | 'afterPause' = 'always'): Env => ({
  contacts: pack.contacts,
  step: { length, hint },
  pick: () => 0,
});

function run(events: Event[], e: Env, from: State = initialState) {
  let state = from;
  const effects: Effect[] = [];
  for (const event of events) {
    const r = reduce(state, event, e);
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
}

const cat = pack.contacts.find((c) => c.id === 'cat')!;
const keys = (digits: string): Event[] => [...digits].map((digit) => ({ type: 'key', digit }));

describe('набор номера', () => {
  it('выбор контакта просит набрать его номер и подсвечивает первую цифру', () => {
    const { state, effects } = run([{ type: 'select', id: 'cat' }], env(3));
    expect(state).toMatchObject({ phase: 'home', selected: 'cat', progress: 0, hintShown: true });
    expect(effects).toEqual([{ kind: 'say', clip: 'phrase-call-cat' }]);
  });

  it('верная цифра звучит тоном и голосом, последняя запускает гудки', () => {
    const number = cat.number.slice(0, 3);
    const { state, effects } = run([{ type: 'select', id: 'cat' }, ...keys(number)], env(3));
    expect(state).toEqual({ phase: 'ringing', callee: { kind: 'contact', id: 'cat' } });
    expect(effects).toContainEqual({ kind: 'dtmf', digit: number[0] });
    expect(effects).toContainEqual({ kind: 'say', clip: `digit-${number[2]}` });
    expect(effects.slice(-2)).toEqual([{ kind: 'dialed', clean: true }, { kind: 'ring' }]);
  });

  it('неверная цифра — мягкий звук, подсказка, звонок не в зачёт; прогресс не теряется', () => {
    const wrong = cat.number[1] === '0' ? '9' : '0';
    const { state, effects } = run(
      [{ type: 'select', id: 'cat' }, ...keys(cat.number[0]! + wrong)],
      env(2, 'afterPause'),
    );
    expect(state).toMatchObject({ phase: 'home', progress: 1, hintShown: true, usedHint: true });
    expect(effects).toContainEqual({ kind: 'fx', clip: 'fx:wrong' });
    const done = run(keys(cat.number[1]!), env(2, 'afterPause'), state);
    expect(done.effects).toContainEqual({ kind: 'dialed', clean: false });
  });

  it('на ступени «подсказка после паузы» цифра подсвечивается только по паузе', () => {
    const e = env(5, 'afterPause');
    const selected = run([{ type: 'select', id: 'cat' }], e).state;
    expect(selected).toMatchObject({ hintShown: false });
    expect(run([{ type: 'pause' }], e, selected).state).toMatchObject({ hintShown: true, usedHint: true });
    const typed = run(keys(cat.number[0]!), e, selected).state;
    expect(typed).toMatchObject({ progress: 1, hintShown: false, usedHint: false });
  });

  it('стирание возвращает подсказку на предыдущую позицию, затем отменяет выбор', () => {
    const e = env(3, 'afterPause');
    const r = run(
      [{ type: 'select', id: 'cat' }, ...keys(cat.number[0]!), { type: 'pause' }, { type: 'backspace' }],
      e,
    );
    expect(r.state).toMatchObject({ selected: 'cat', progress: 0, hintShown: false, usedHint: true });
    expect(reduce(r.state, { type: 'backspace' }, e).state).toEqual(initialState);
  });

  it('выбор другого контакта начинает набор заново', () => {
    const { state } = run(
      [{ type: 'select', id: 'cat' }, ...keys(cat.number[0]!), { type: 'select', id: 'owl' }],
      env(3),
    );
    expect(state).toMatchObject({ selected: 'owl', progress: 0 });
  });
});

describe('свободная игра', () => {
  it('без выбранного контакта цифры просто звучат и копятся', () => {
    const { state, effects } = run(keys('42'), env(3));
    expect(state).toMatchObject({ phase: 'home', free: '42' });
    expect(effects).toEqual([
      { kind: 'dtmf', digit: '4' },
      { kind: 'say', clip: 'digit-4' },
      { kind: 'dtmf', digit: '2' },
      { kind: 'say', clip: 'digit-2' },
    ]);
  });

  it('на пределе длины можно исправить последнюю цифру до звонка', () => {
    const number = '0'.repeat(FREE_MAX);
    const full = run(keys(number), env(3));
    expect(full.state).toMatchObject({ phase: 'home', free: number });
    expect(run(keys('8'), env(3), full.state)).toEqual({ state: full.state, effects: [] });
    const edited = run([{ type: 'backspace' }, ...keys('1')], env(3), full.state);
    expect(edited.state).toMatchObject({ free: number.slice(0, -1) + '1' });
  });

  it('пустой номер нельзя стереть или вызвать', () => {
    expect(run([{ type: 'backspace' }, { type: 'call' }], env(3))).toEqual({ state: initialState, effects: [] });
  });

  it('номер контакта, набранный по памяти, и зелёная трубка — звонок этому контакту', () => {
    const { state, effects } = run([...keys(cat.number.slice(0, 2)), { type: 'call' }], env(2));
    expect(state).toEqual({ phase: 'ringing', callee: { kind: 'contact', id: 'cat' } });
    expect(effects).not.toContainEqual(expect.objectContaining({ kind: 'dialed' }));
  });

  it('незнакомый номер сохраняется при сбросе во время гудков', () => {
    const { state } = run([...keys('01'), { type: 'call' }], env(2));
    expect(state).toEqual({ phase: 'ringing', callee: { kind: 'unknown', number: '01' } });
    expect(reduce(state, { type: 'hangUp' }, env(2))).toEqual({
      state: { ...initialState, free: '01' },
      effects: [{ kind: 'stopAll' }],
    });
  });
});

describe('звонок без набора', () => {
  it('dial сразу запускает гудки контакту и не идёт в зачёт набора', () => {
    const { state, effects } = run([{ type: 'dial', id: 'fox' }], env(3));
    expect(state).toEqual({ phase: 'ringing', callee: { kind: 'contact', id: 'fox' } });
    expect(effects).toEqual([{ kind: 'ring' }]);
  });
});

describe('разговор', () => {
  const ringing: State = { phase: 'ringing', callee: { kind: 'contact', id: 'cat' } };

  it('после гудков — приветствие, рассказ, просьба, ожидание действия, похвала, прощание, домой', () => {
    let r = reduce(ringing, { type: 'ringDone' }, env(3));
    expect(r.effects).toEqual([{ kind: 'stopRing' }, { kind: 'line', clip: 'line-cat-greeting-1', seq: 1 }]);
    r = reduce(r.state, { type: 'lineEnded', seq: 1 }, env(3));
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-chat-1', seq: 2 }]);
    r = reduce(r.state, { type: 'lineEnded', seq: 2 }, env(3));
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-action-1', seq: 3 }]);
    r = reduce(r.state, { type: 'lineEnded', seq: 3 }, env(3));
    expect(r.state).toMatchObject({ phase: 'talking', waiting: true, action: 'wave' });
    r = reduce(r.state, { type: 'action' }, env(3));
    expect(r.state).toMatchObject({ acted: true });
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-praise-1', seq: 4 }]);
    r = reduce(r.state, { type: 'lineEnded', seq: 4 }, env(3));
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-goodbye-1', seq: 5 }]);
    r = reduce(r.state, { type: 'lineEnded', seq: 5 }, env(3));
    expect(r.state).toEqual(initialState);
  });

  it('просьба выбирается из вариантов, и ожидается её действие', () => {
    const second: Env = { ...env(3), pick: (n) => n - 1 };
    const r = run([{ type: 'ringDone' }], second, ringing);
    expect(r.state).toMatchObject({ action: 'tap' });
    expect((r.state as { script: { clip: string }[] }).script.map((line) => line.clip)).toContain('line-cat-action-2');
  });

  it('окончание устаревшей реплики игнорируется', () => {
    const talking = reduce(ringing, { type: 'ringDone' }, env(3)).state;
    expect(reduce(talking, { type: 'lineEnded', seq: 99 }, env(3)).state).toBe(talking);
  });

  it('без действия просьба повторяется один раз, потом прощание без похвалы', () => {
    let state = run(
      [
        { type: 'ringDone' },
        { type: 'lineEnded', seq: 1 },
        { type: 'lineEnded', seq: 2 },
        { type: 'lineEnded', seq: 3 },
      ],
      env(3),
      ringing,
    ).state;
    let r = reduce(state, { type: 'waitTimeout' }, env(3));
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-action-1', seq: 4 }]);
    state = reduce(r.state, { type: 'lineEnded', seq: 4 }, env(3)).state;
    r = reduce(state, { type: 'waitTimeout' }, env(3));
    expect(r.effects).toEqual([{ kind: 'line', clip: 'line-cat-goodbye-1', seq: 5 }]);
  });

  it('красная трубка в любой момент возвращает домой и глушит звук', () => {
    const talking = reduce(ringing, { type: 'ringDone' }, env(3)).state;
    expect(reduce(talking, { type: 'hangUp' }, env(3))).toEqual({
      state: initialState,
      effects: [{ kind: 'stopAll' }],
    });
    expect(reduce(ringing, { type: 'hangUp' }, env(3)).state).toEqual(initialState);
  });

  it('после ответа об отсутствии абонента номер остаётся для исправления', () => {
    const r = run([...keys('019'), { type: 'call' }, { type: 'ringDone' }], env(3));
    expect(r.effects.slice(-3)).toEqual([
      { kind: 'ring' },
      { kind: 'stopRing' },
      { kind: 'line', clip: 'phrase-number-not-found', seq: 1 },
    ]);
    const expected = { state: { ...initialState, free: '019' }, effects: [{ kind: 'stopAll' }] };
    expect(reduce(r.state, { type: 'lineEnded', seq: 1 }, env(3))).toEqual(expected);
    expect(reduce(r.state, { type: 'hangUp' }, env(3))).toEqual(expected);
  });
});

describe('лестница длины номера', () => {
  it(`${STREAK_TO_ADVANCE} чистых звонка подряд — следующая ступень, ошибка сбрасывает серию`, () => {
    let p = initialProgress;
    p = recordDial(p, true, 5);
    p = recordDial(p, false, 5);
    expect(p.dialing).toEqual({ step: 0, streak: 0 });
    for (let i = 0; i < STREAK_TO_ADVANCE; i++) p = recordDial(p, true, 5);
    expect(p.dialing).toEqual({ step: 1, streak: 0 });
  });

  it('с последней ступени не уходит', () => {
    let p = { ...initialProgress, dialing: { step: 4, streak: 0 } };
    for (let i = 0; i < 10; i++) p = recordDial(p, true, 5);
    expect(p.dialing.step).toBe(4);
  });

  it('у всех ступеней из пака номера контактов различимы', () => {
    for (const step of pack.ladders.dialing) {
      const numbers = pack.contacts.map((c) => c.number.slice(0, step.length));
      expect(new Set(numbers).size).toBe(numbers.length);
    }
  });
});
