import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioProvider, type AudioEngine, type PlayResult } from '../audio';
import { clipId, pack } from '../content';
import type { ComponentProps } from 'react';
import { PhoneScreen as GamePhone } from './PhoneScreen';
import type { Timing } from './call/useCallFlow';
import { defaultSettings } from './parent/settings';
import { loadProgress } from './progress';
import { useProgress } from './useProgress';

function PhoneScreen(props: Omit<ComponentProps<typeof GamePhone>, 'progress' | 'updateProgress'>) {
  const save = useProgress();
  return <GamePhone {...save} {...props} />;
}

const TIMING: Timing = { pauseHint: 4000, ringDelay: 100, ring: 1000, wait: 3000, silentLine: 0 };

/** Движок-заглушка: записывает, что проигрывалось; реплики «заканчиваются» сразу. */
function fakeEngine() {
  const played: string[] = [];
  const engine = {
    play: vi.fn((id: string) => {
      played.push(id);
      return Promise.resolve<PlayResult>('ended');
    }),
    playSequence: vi.fn((clips: string[]) => {
      played.push(...clips);
      return Promise.resolve<PlayResult>('ended');
    }),
    dtmf: vi.fn((key: string) => {
      played.push(`dtmf:${key}`);
      return Promise.resolve<PlayResult>('ended');
    }),
    loop: vi.fn((id: string) => {
      played.push(id);
      return new Promise<PlayResult>(() => {});
    }),
    stop: vi.fn(),
    stopAll: vi.fn(),
  };
  return { engine: engine as unknown as AudioEngine, played, spies: engine };
}

const press = (name: string) => fireEvent.pointerDown(screen.getByRole('button', { name }));
const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe('экран «Позвони по номеру»', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    // Первые варианты реплик: у Котика первая просьба — помахать.
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('звонок Котику: выбор, набор, гудки, разговор с действием, возврат домой', async () => {
    const { engine, played } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    const cat = pack.contacts.find((c) => c.id === 'cat')!;
    const [first, digit] = [cat.number[0]!, cat.number[1]!];

    press('Котик');
    expect(played).toContain('phrase-call-cat');
    expect(screen.getByRole('button', { name: first })).toHaveAttribute('data-state', 'hint');

    press(first);
    press(digit);
    expect(played).toEqual(expect.arrayContaining([`dtmf:${digit}`, `digit-${digit}`]));
    expect(screen.getByRole('button', { name: 'Положить трубку, Котик' })).toBeInTheDocument();
    await advance(TIMING.ringDelay);
    expect(played).toContain('loop:ringback');

    await advance(TIMING.ring);
    await flush();
    expect(played.some((id) => id.startsWith('line-cat-greeting-'))).toBe(true);
    expect(played).toContain('line-cat-action-1');

    press('Помахать');
    await flush();
    await flush();
    expect(played.some((id) => id.startsWith('line-cat-praise-'))).toBe(true);
    expect(played.some((id) => id.startsWith('line-cat-goodbye-'))).toBe(true);
    expect(screen.getByRole('button', { name: 'Котик' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('allo.progress.v1')!)).toMatchObject({ dialing: { step: 0, streak: 1 } });
  });

  it('красная трубка во время гудков возвращает домой и глушит звук', async () => {
    const { engine, spies } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    press('Мишка');
    for (const digit of pack.contacts.find((c) => c.id === 'bear')!.number.slice(0, 2)) press(digit);
    press('Положить трубку, Мишка');
    expect(spies.stopAll).toHaveBeenCalled();
    await advance(TIMING.ringDelay + TIMING.ring);
    expect(spies.loop).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Мишка' })).toBeInTheDocument();
  });

  it('свободный набор: цифры звучат, зелёная трубка звонит', async () => {
    const { engine, played } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    press('0');
    expect(played).toEqual(['dtmf:0', 'digit-0']);
    press('Позвонить');
    expect(screen.getByRole('button', { name: /^Положить трубку/ })).toBeInTheDocument();
  });

  it('звёздочка и решётка дают тон, их можно стереть до пустой строки', () => {
    const { engine, played } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    const call = screen.getByRole('button', { name: 'Позвонить' });
    expect(call).toBeDisabled();
    press('*');
    press('#');
    expect(played).toEqual(['dtmf:*', 'dtmf:#']);
    expect(screen.getByTestId('dial-area')).toHaveTextContent('*#');
    expect(call).toBeEnabled();
    press('Стереть цифру');
    press('Стереть цифру');
    expect(call).toBeDisabled();
    expect(screen.getByTestId('dial-area')).toBeEmptyDOMElement();
  });

  it('можно исправить номер после голосового ответа и позвонить Котику', async () => {
    const { engine, played } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Стереть цифру' })).not.toBeInTheDocument();
    press('1');
    press('9');
    press('Позвонить');
    expect(screen.getByRole('img', { name: 'Неизвестный номер' })).toBeInTheDocument();
    await advance(TIMING.ringDelay + TIMING.ring);
    await flush();
    expect(played.slice(-2)).toEqual(['loop:ringback', 'phrase-number-not-found']);
    expect(screen.getByTestId('dial-area')).toHaveTextContent('19');
    press('Стереть цифру');
    expect(screen.getByTestId('dial-area')).toHaveTextContent(/^1$/);
    press('5');
    press('Позвонить');
    expect(screen.getByRole('button', { name: 'Положить трубку, Котик' })).toBeInTheDocument();
  });

  it('на поздней ступени подсказка появляется только после паузы', async () => {
    localStorage.setItem(
      'allo.progress.v1',
      JSON.stringify({ dialing: { step: pack.ladders.dialing.length - 1, streak: 0 } }),
    );
    const { engine } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    press('Сова');
    const first = screen.getByRole('button', { name: pack.contacts.find((c) => c.id === 'owl')!.number[0]! });
    expect(first).toHaveAttribute('data-state', 'idle');
    await advance(TIMING.pauseHint);
    expect(first).toHaveAttribute('data-state', 'hint');
  });

  it('входящий ждёт конца задания и после разговора начинает следующее', async () => {
    localStorage.setItem('allo.progress.v1', JSON.stringify({ mode: 'letters' }));
    const { engine, played } = fakeEngine();
    const letters = pack.ladders.reading[0]!;
    if (letters.kind !== 'sounds') throw new Error('Первая ступень чтения должна быть про звуки');
    const [first, second] = letters.letters;
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} incomingTiming={{ cooldown: 100 }} />
      </AudioProvider>,
    );
    await flush();
    await advance(100);
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();

    press(first!);
    await flush();
    expect(screen.getByRole('button', { name: 'Ответить' })).toBeVisible();
    expect(played).not.toContain(clipId.sound(second!));
    press('Ответить');
    expect(screen.getByRole('button', { name: /^Положить трубку/ })).toBeVisible();
    expect(played).not.toContain('loop:ringback');
    expect(played).not.toContain(clipId.sound(second!));

    press(screen.getByRole('button', { name: /^Положить трубку/ }).getAttribute('aria-label')!);
    await flush();
    expect(played).toContain(clipId.sound(second!));
    expect(screen.getByRole('button', { name: second })).toBeVisible();
    expect(JSON.parse(localStorage.getItem('allo.progress.v1')!)).toMatchObject({
      reading: { step: 0, streak: 1 },
      incoming: { step: 0, streak: 1 },
    });
  });

  it('доигрывает начатый разговор после разрядки и завершает сессию после отбоя', async () => {
    const { engine } = fakeEngine();
    const onSessionEnd = vi.fn();
    const game = (battery: number) => (
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} battery={battery} onSessionEnd={onSessionEnd} />
      </AudioProvider>
    );
    const { rerender } = render(game(0.01));
    const cat = pack.contacts.find((c) => c.id === 'cat')!;
    press('Котик');
    for (const digit of cat.number.slice(0, 2)) press(digit);
    await advance(TIMING.ringDelay + TIMING.ring);
    await flush();
    expect(screen.getByRole('button', { name: 'Помахать' })).toBeVisible();
    rerender(game(0));
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0');
    expect(onSessionEnd).not.toHaveBeenCalled();
    press('Помахать');
    await flush();
    expect(onSessionEnd).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Котик' })).not.toBeInTheDocument();
  });

  it('применяет разрешённые режимы и фиксированную ступень без изменения автопрогресса', async () => {
    localStorage.setItem('allo.progress.v1', JSON.stringify({ mode: 'letters' }));
    const { engine } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen settings={{ ...defaultSettings, letters: false, incoming: false, dialingStep: 1 }} />
      </AudioProvider>,
    );
    await advance(180_001);
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /букв/i })).not.toBeInTheDocument();
    const cat = pack.contacts.find((c) => c.id === 'cat')!;
    press('Котик');
    const length = pack.ladders.dialing[1]!.length;
    for (const digit of cat.number.slice(0, length)) press(digit);
    expect(screen.getByRole('button', { name: 'Положить трубку, Котик' })).toBeInTheDocument();
    expect(loadProgress().dialing).toEqual({ step: 0, streak: 0 });
  });

  it('сохраняет подсказку и автослияние отдельно от показа образца', async () => {
    localStorage.setItem('allo.progress.v1', JSON.stringify({ mode: 'letters', reading: { step: 1 } }));
    const { engine } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen readingTiming={{ pause: 50, silentLine: 0, slide: 1 }} />
      </AudioProvider>,
    );
    const stats = () => loadProgress().syllables;
    await flush();
    expect(stats()).toEqual({});
    await advance(50);
    expect(stats()).toEqual({ АУ: { merged: 0, automatic: 0, hints: 1 } });
    await advance(50);
    expect(stats()).toEqual({ АУ: { merged: 0, automatic: 1, hints: 1 } });
  });
});
