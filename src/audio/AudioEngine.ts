import { SYNTH_CLIPS } from './synth';

/**
 * Каналы:
 * - voice — голос: одновременно звучит одна фраза/последовательность, новая прерывает старую;
 * - fx    — короткие звуки (DTMF, «буп»): накладываются друг на друга и на голос;
 * - loop  — зацикленные гудки/рингтон: один за раз, играет до stop('loop').
 */
export type Channel = 'voice' | 'fx' | 'loop';

/** ended — доиграло; interrupted — прервано новой командой или stop; missing — нет ни одного клипа. */
export type PlayResult = 'ended' | 'interrupted' | 'missing';

/** id клипа или пауза в миллисекундах. */
export type SequenceItem = string | { pause: number };

export interface PlayOptions {
  channel?: Channel;
}

export interface SequenceOptions extends PlayOptions {
  /** Пауза между клипами (мс). */
  gapMs?: number;
  /** Вызывается в момент начала каждого клипа (индекс в items) — для караоке-подсветки слогов. */
  onStep?: (index: number) => void;
}

export interface AudioEngineDeps {
  createContext: () => AudioContext;
  /** URL файла клипа по id (обычно `${BASE_URL}audio/${id}.mp3`). */
  clipUrl: (id: string) => string;
  fetchClip: (url: string) => Promise<ArrayBuffer>;
  warn?: (message: string) => void;
}

interface Playback {
  sources: AudioBufferSourceNode[];
  timers: ReturnType<typeof setTimeout>[];
  finish: (result: PlayResult) => void;
}

const EXCLUSIVE: Record<Channel, boolean> = { voice: true, fx: false, loop: true };

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private unavailable = false;
  private master: GainNode | null = null;
  private volume = 1;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly active: Record<Channel, Set<Playback>> = { voice: new Set(), fx: new Set(), loop: new Set() };
  /** Номер последней команды в канале: защищает от наложения, если клипы ещё грузились. */
  private readonly generation: Record<Channel, number> = { voice: 0, fx: 0, loop: 0 };

  private readonly deps: AudioEngineDeps;

  constructor(deps: AudioEngineDeps) {
    this.deps = deps;
  }

  /**
   * AudioContext создаётся лениво и один на всё приложение.
   * null — Web Audio в браузере нет: игра продолжает работать без звука (все play → 'missing').
   */
  get context(): AudioContext | null {
    if (!this.ctx && !this.unavailable) {
      try {
        this.ctx = this.deps.createContext();
      } catch (error) {
        this.unavailable = true;
        this.deps.warn?.(`Аудио: Web Audio недоступен (${String(error)}), игра без звука`);
        return null;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  get state(): AudioContextState | 'uncreated' | 'unavailable' {
    if (this.unavailable) return 'unavailable';
    return this.ctx ? this.ctx.state : 'uncreated';
  }

  /**
   * Вызывать из обработчика жеста пользователя (касание): мобильные браузеры
   * разрешают звук только так. Повторный вызов безопасен.
   */
  async unlock(): Promise<boolean> {
    const ctx = this.context;
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return (ctx.state as AudioContextState) === 'running';
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.master && this.ctx) this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
  }

  /** Загружает и декодирует клип (один раз). null — клипа нет или он не декодируется. */
  load(id: string): Promise<AudioBuffer | null> {
    let cached = this.buffers.get(id);
    if (!cached) {
      cached = this.loadUncached(id);
      this.buffers.set(id, cached);
    }
    return cached;
  }

  async preload(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => this.load(id)));
  }

  play(id: string, options: PlayOptions = {}): Promise<PlayResult> {
    return this.playSequence([id], options);
  }

  /** Клипы подряд без зазоров: время старта считается по часам AudioContext, а не таймерами. */
  async playSequence(items: readonly SequenceItem[], options: SequenceOptions = {}): Promise<PlayResult> {
    const { channel = 'voice', gapMs = 0, onStep } = options;
    const token = this.claim(channel);

    const buffers = await Promise.all(items.map((it) => (typeof it === 'string' ? this.load(it) : null)));
    if (this.generation[channel] !== token) return 'interrupted';
    if (!buffers.some(Boolean)) return 'missing';

    const ctx = this.ctx!; // буферы есть только при созданном контексте
    const now = ctx.currentTime;
    let t = now;
    const sources: AudioBufferSourceNode[] = [];
    const steps: { index: number; at: number }[] = [];
    items.forEach((item, index) => {
      if (typeof item !== 'string') {
        t += item.pause / 1000;
        return;
      }
      const buffer = buffers[index];
      if (!buffer) return; // отсутствующий клип пропускаем, остальное звучит
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.master!);
      source.start(t);
      sources.push(source);
      steps.push({ index, at: t });
      t += buffer.duration + gapMs / 1000;
    });
    return this.track(channel, sources, steps, now, onStep);
  }

  /** Зацикленный звук (гудки, рингтон) в канале loop. Промис завершится после stop('loop'). */
  async loop(id: string): Promise<PlayResult> {
    const token = this.claim('loop');
    const buffer = await this.load(id);
    if (this.generation.loop !== token) return 'interrupted';
    if (!buffer) return 'missing';
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.master!);
    source.start(ctx.currentTime);
    return this.track('loop', [source], [], ctx.currentTime);
  }

  /** Тон клавиши телефона. */
  dtmf(key: string): Promise<PlayResult> {
    return this.play(`dtmf:${key}`, { channel: 'fx' });
  }

  stop(channel: Channel): void {
    this.generation[channel]++;
    for (const playback of [...this.active[channel]]) playback.finish('interrupted');
  }

  stopAll(): void {
    (Object.keys(this.active) as Channel[]).forEach((c) => this.stop(c));
  }

  /** Сколько воспроизведений сейчас активно в канале (для отладки и тестов). */
  activeCount(channel: Channel): number {
    return this.active[channel].size;
  }

  private claim(channel: Channel): number {
    if (EXCLUSIVE[channel]) this.stop(channel);
    return this.generation[channel];
  }

  private track(
    channel: Channel,
    sources: AudioBufferSourceNode[],
    steps: { index: number; at: number }[],
    now: number,
    onStep?: (index: number) => void,
  ): Promise<PlayResult> {
    return new Promise((resolve) => {
      let done = false;
      let ended = 0;
      const timers = onStep
        ? steps.map(({ index, at }) => setTimeout(() => !done && onStep(index), Math.max(0, (at - now) * 1000)))
        : [];
      const playback: Playback = {
        sources,
        timers,
        finish: (result) => {
          if (done) return;
          done = true;
          this.active[channel].delete(playback);
          timers.forEach(clearTimeout);
          if (result === 'interrupted') {
            for (const s of sources) {
              s.onended = null;
              try {
                s.stop();
              } catch {
                /* ещё не стартовал или уже остановлен */
              }
            }
          }
          resolve(result);
        },
      };
      for (const s of sources) {
        s.onended = () => {
          if (++ended === sources.length) playback.finish('ended');
        };
      }
      this.active[channel].add(playback);
    });
  }

  private async loadUncached(id: string): Promise<AudioBuffer | null> {
    const synth = SYNTH_CLIPS[id];
    const ctx = this.context;
    if (!ctx) return null;
    if (synth) {
      const { sampleRate, data } = synth(ctx.sampleRate);
      const buffer = ctx.createBuffer(1, data.length, sampleRate);
      buffer.copyToChannel(data, 0);
      return buffer;
    }
    try {
      const bytes = await this.deps.fetchClip(this.deps.clipUrl(id));
      return await ctx.decodeAudioData(bytes);
    } catch (error) {
      this.deps.warn?.(`Аудио: клип «${id}» не загрузился (${String(error)})`);
      return null;
    }
  }
}
