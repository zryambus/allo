// Поддельный Web Audio для jsdom: хватает для AudioEngine и проверок расписания.
// Время (currentTime) и окончание источников (finish) тест двигает сам.

export class FakeAudioParam {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
  }
}

class FakeNode {
  connected: unknown[] = [];
  connect<T>(node: T): T {
    this.connected.push(node);
    return node;
  }
  disconnect() {
    this.connected = [];
  }
}

export class FakeAudioBuffer {
  readonly duration: number;
  private readonly channels: Float32Array[];
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(c: number) {
    return this.channels[c]!;
  }
  copyToChannel(data: Float32Array, c: number) {
    this.channels[c]!.set(data);
  }
}

export class FakeBufferSource extends FakeNode {
  buffer: FakeAudioBuffer | null = null;
  loop = false;
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stopped = false;
  start(when = 0) {
    this.startedAt = when;
  }
  stop() {
    this.stopped = true;
    this.onended?.();
  }
  /** Тест: источник доиграл сам. */
  finish() {
    this.onended?.();
  }
}

export class FakeGain extends FakeNode {
  gain = new FakeAudioParam();
}

export class FakeOscillator extends FakeNode {
  frequency = new FakeAudioParam();
  start() {}
  stop() {}
}

export class FakeAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  sources: FakeBufferSource[] = [];
  /** Длительность буфера, который вернёт decodeAudioData (с). */
  decodedDuration = 0.5;

  async resume() {
    this.state = 'running';
  }
  createGain() {
    return new FakeGain();
  }
  createOscillator() {
    return new FakeOscillator();
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return new FakeAudioBuffer(channels, length, sampleRate);
  }
  createBufferSource() {
    const s = new FakeBufferSource();
    this.sources.push(s);
    return s;
  }
  async decodeAudioData(_bytes: ArrayBuffer) {
    return new FakeAudioBuffer(1, Math.round(this.decodedDuration * this.sampleRate), this.sampleRate);
  }
}
