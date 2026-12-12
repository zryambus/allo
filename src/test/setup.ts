import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { FakeAudioContext } from './fakeAudio';

// jsdom не умеет Web Audio.
vi.stubGlobal('AudioContext', FakeAudioContext);

// Без globals: true Testing Library не чистит DOM сама.
afterEach(() => cleanup());
