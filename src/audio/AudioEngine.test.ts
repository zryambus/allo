import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../test/fakeAudio';
import { AudioEngine } from './AudioEngine';

let ctx: FakeAudioContext;
let fetchClip: ReturnType<typeof vi.fn<(url: string) => Promise<ArrayBuffer>>>;
let engine: AudioEngine;

beforeEach(() => {
  ctx = new FakeAudioContext();
  fetchClip = vi.fn(async (url: string) => {
    if (url.includes('missing')) throw new Error('404');
    return new ArrayBuffer(8);
  });
  engine = new AudioEngine({
    createContext: () => ctx as unknown as AudioContext,
    clipUrl: (id) => `/audio/${id}.mp3`,
    fetchClip,
  });
});

afterEach(() => vi.useRealTimers());

/** Дать завершиться загрузке клипов (промисы). */
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('AudioEngine', () => {
  it('разблокирует AudioContext по жесту', async () => {
    expect(engine.state).toBe('uncreated');
    expect(await engine.unlock()).toBe(true);
    expect(engine.state).toBe('running');
  });

  it('проигрывает клип сразу и сообщает, что он доиграл', async () => {
    ctx.currentTime = 2;
    const result = engine.play('mama');
    await flush();
    expect(fetchClip).toHaveBeenCalledWith('/audio/mama.mp3');
    const [source] = ctx.sources;
    expect(source!.startedAt).toBe(2);
    source!.finish();
    expect(await result).toBe('ended');
    expect(engine.activeCount('voice')).toBe(0);
  });

  it('новая фраза прерывает старую — голоса не накладываются', async () => {
    const first = engine.play('mama');
    await flush();
    const second = engine.play('papa');
    expect(await first).toBe('interrupted');
    expect(ctx.sources[0]!.stopped).toBe(true);
    await flush();
    expect(engine.activeCount('voice')).toBe(1);
    ctx.sources[1]!.finish();
    expect(await second).toBe('ended');
  });

  it('если вторая команда пришла, пока первая грузилась, первая вообще не звучит', async () => {
    const first = engine.play('mama');
    const second = engine.play('papa');
    expect(await first).toBe('interrupted');
    await flush();
    expect(ctx.sources).toHaveLength(1);
    ctx.sources[0]!.finish();
    expect(await second).toBe('ended');
  });

  it('последовательность: клипы встык по часам AudioContext, с паузами и зазорами', async () => {
    ctx.decodedDuration = 0.5;
    const result = engine.playSequence(['m', { pause: 200 }, 'a', 'ma'], { gapMs: 100 });
    await flush();
    expect(ctx.sources.map((s) => s.startedAt)).toEqual([0, 0.8, 1.4]);
    ctx.sources.forEach((s) => s.finish());
    expect(await result).toBe('ended');
  });

  it('onStep вызывается в момент начала каждого клипа (караоке)', async () => {
    vi.useFakeTimers();
    const onStep = vi.fn();
    void engine.playSequence(['ma', 'ma'], { onStep });
    await vi.advanceTimersByTimeAsync(1);
    expect(onStep).toHaveBeenCalledWith(0);
    expect(onStep).not.toHaveBeenCalledWith(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it('после прерывания onStep больше не вызывается', async () => {
    vi.useFakeTimers();
    const onStep = vi.fn();
    void engine.playSequence(['ma', 'ma'], { onStep });
    await vi.advanceTimersByTimeAsync(1);
    engine.stop('voice');
    await vi.advanceTimersByTimeAsync(1000);
    expect(onStep).toHaveBeenCalledTimes(1);
  });

  it('отсутствующий клип: одиночный — missing, в последовательности пропускается', async () => {
    expect(await engine.play('missing')).toBe('missing');
    const seq = engine.playSequence(['missing', 'ma']);
    await flush();
    expect(ctx.sources).toHaveLength(1);
    ctx.sources[0]!.finish();
    expect(await seq).toBe('ended');
  });

  it('каждый клип загружается один раз', async () => {
    await engine.preload(['ma', 'ma', 'pa']);
    await engine.preload(['ma']);
    expect(fetchClip).toHaveBeenCalledTimes(2);
  });

  it('синтезированные клипы не ходят в сеть', async () => {
    const result = engine.dtmf('5');
    await flush();
    expect(fetchClip).not.toHaveBeenCalled();
    expect(ctx.sources[0]!.buffer!.duration).toBeCloseTo(0.16);
    ctx.sources[0]!.finish();
    expect(await result).toBe('ended');
  });

  it('тоны клавиш (fx) накладываются друг на друга и не прерывают голос', async () => {
    void engine.play('mama');
    void engine.dtmf('1');
    void engine.dtmf('2');
    await flush();
    expect(engine.activeCount('voice')).toBe(1);
    expect(engine.activeCount('fx')).toBe(2);
    expect(ctx.sources.some((s) => s.stopped)).toBe(false);
  });

  it('гудки зациклены и играют до stop("loop")', async () => {
    const result = engine.loop('loop:ringback');
    await flush();
    expect(ctx.sources[0]!.loop).toBe(true);
    engine.stop('loop');
    expect(await result).toBe('interrupted');
  });

  it('stopAll останавливает все каналы', async () => {
    const voice = engine.play('mama');
    const loop = engine.loop('loop:ringtone');
    await flush();
    engine.stopAll();
    expect(await voice).toBe('interrupted');
    expect(await loop).toBe('interrupted');
  });

  it('без Web Audio игра не падает: звука нет, всё возвращает missing', async () => {
    const warn = vi.fn();
    const silent = new AudioEngine({
      createContext: () => {
        throw new ReferenceError("Can't find variable: AudioContext");
      },
      clipUrl: (id) => id,
      fetchClip,
      warn,
    });
    expect(await silent.unlock()).toBe(false);
    expect(silent.state).toBe('unavailable');
    expect(await silent.play('mama')).toBe('missing');
    expect(await silent.dtmf('1')).toBe('missing');
    expect(await silent.loop('loop:ringback')).toBe('missing');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('громкость ограничена 0…1 и применяется к общему усилению', async () => {
    engine.setVolume(1.5);
    expect(engine.getVolume()).toBe(1);
    void engine.play('ma');
    await flush();
    engine.setVolume(0.3);
    const master = ctx.sources[0]!.connected[0] as { gain: { value: number } };
    expect(master.gain.value).toBe(0.3);
  });
});
