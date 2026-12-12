import type { IncomingCaller } from '../../content';

export interface IncomingState {
  caller: IncomingCaller;
  activeSyllable: number | null;
  readSyllables: number[];
  hinted: boolean;
}

export type IncomingEvent =
  | { type: 'offer'; caller: IncomingCaller }
  | { type: 'highlight'; syllable: number | null }
  | { type: 'readSyllable'; syllable: number }
  | { type: 'hint'; syllable: number }
  | { type: 'close' };

export function reduceIncoming(state: IncomingState | null, event: IncomingEvent): IncomingState | null {
  switch (event.type) {
    case 'offer':
      return { caller: event.caller, activeSyllable: null, readSyllables: [], hinted: false };
    case 'close':
      return null;
    case 'highlight':
      return state ? { ...state, activeSyllable: event.syllable } : state;
    case 'readSyllable':
      if (!state || !state.caller.syllables[event.syllable]) return state;
      return {
        ...state,
        activeSyllable: event.syllable,
        readSyllables: state.readSyllables.includes(event.syllable)
          ? state.readSyllables
          : [...state.readSyllables, event.syllable],
      };
    case 'hint':
      return state ? { ...state, activeSyllable: event.syllable, hinted: true } : state;
  }
}

export function hasReadEverySyllable(state: IncomingState): boolean {
  return state.readSyllables.length === state.caller.syllables.length;
}
