import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom не умеет Web Audio — минимальная заглушка AudioContext для тестов.
class FakeAudioParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}
class FakeNode {
  connect = vi.fn((n: unknown) => n);
  disconnect = vi.fn();
}
class FakeOscillator extends FakeNode {
  frequency = new FakeAudioParam();
  start = vi.fn();
  stop = vi.fn();
}
class FakeGain extends FakeNode {
  gain = new FakeAudioParam();
}
class FakeAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 0;
  destination = new FakeNode();
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  createOscillator = () => new FakeOscillator();
  createGain = () => new FakeGain();
}
vi.stubGlobal('AudioContext', FakeAudioContext);

// Без globals: true Testing Library не чистит DOM сама.
afterEach(() => cleanup());
