import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioProvider, type AudioEngine, type PlayResult } from '../audio';
import { pack } from '../content';
import { PhoneScreen } from './PhoneScreen';
import type { Timing } from './call/useCallFlow';

const TIMING: Timing = { pauseHint: 4000, ringDelay: 100, ring: 1000, wait: 3000, silentLine: 0 };

/** Движок-заглушка: записывает, что проигрывалось; реплики «заканчиваются» сразу. */
function fakeEngine() {
  const played: string[] = [];
  const engine = {
    play: vi.fn((id: string) => {
      played.push(id);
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
  });
  afterEach(() => vi.useRealTimers());

  it('звонок Котику: выбор, набор, гудки, разговор с действием, возврат домой', async () => {
    const { engine, played } = fakeEngine();
    render(
      <AudioProvider engine={engine}>
        <PhoneScreen timing={TIMING} />
      </AudioProvider>,
    );
    const cat = pack.contacts.find((c) => c.id === 'cat')!;
    const digit = cat.number[0]!;

    press('Котик');
    expect(played).toContain('phrase-call-cat');
    expect(screen.getByRole('button', { name: digit })).toHaveAttribute('data-state', 'hint');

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
    press(pack.contacts.find((c) => c.id === 'bear')!.number[0]!);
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
});
