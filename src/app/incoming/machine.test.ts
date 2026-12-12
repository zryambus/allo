import { describe, expect, it } from 'vitest';
import { incomingCallers, pack } from '../../content';
import { hasReadEverySyllable, reduceIncoming } from './machine';

const caller = incomingCallers(pack).find(({ contact }) => contact.word === 'МИША')!;

describe('автомат входящего звонка', () => {
  it('подсвечивает и отмечает слоги по отдельности', () => {
    let state = reduceIncoming(null, { type: 'offer', caller });
    expect(state).toMatchObject({ activeSyllable: null, readSyllables: [], hinted: false });

    state = reduceIncoming(state, { type: 'readSyllable', syllable: 0 });
    expect(state?.activeSyllable).toBe(0);
    expect(hasReadEverySyllable(state!)).toBe(false);

    state = reduceIncoming(state, { type: 'readSyllable', syllable: 1 });
    expect(hasReadEverySyllable(state!)).toBe(true);
  });

  it('сохраняет признак подсказки и закрывает звонок', () => {
    const state = reduceIncoming(null, { type: 'offer', caller });
    const hinted = reduceIncoming(state, { type: 'hint', syllable: 0 });
    expect(hinted?.hinted).toBe(true);
    expect(reduceIncoming(hinted, { type: 'close' })).toBeNull();
  });

  it('игнорирует индекс слога за пределами слова', () => {
    const state = reduceIncoming(null, { type: 'offer', caller });
    expect(reduceIncoming(state, { type: 'readSyllable', syllable: 20 })).toBe(state);
  });
});
