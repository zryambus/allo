import { describe, expect, it } from 'vitest';
import { pack, type ReadingStep } from '../../content';
import {
  itemsOf,
  reduceReading,
  startItem,
  type BlendState,
  type FindState,
  type ReadingEffect,
  type ReadingEnv,
  type ReadingEvent,
  type ReadingResult,
  type ReadingState,
} from './machine';

const env = (step: ReadingStep, demo = false): ReadingEnv => ({ pack, step, demo });

const sounds = (letters: string[], demo = false) => env({ kind: 'sounds', letters }, demo);
const syllables = (list: string[], demo = false) => env({ kind: 'syllables', syllables: list }, demo);
const words = (list: string[], demo = false) => env({ kind: 'words', words: list }, demo);

/** Сворачивает события в состояние и собирает эффекты. */
function run(events: ReadingEvent[], e: ReadingEnv, from: ReadingState) {
  let state = from;
  const effects: ReadingEffect[] = [];
  for (const event of events) {
    const r = reduceReading(state, event, e);
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
}

/** Строка, которая сейчас звучит, закончилась. */
const ended = (state: ReadingState): ReadingEvent => ({ type: 'lineEnded', seq: state.seq });

/** Заканчивает текущую строку и возвращает результат. */
function end(state: ReadingState, e: ReadingEnv): ReadingResult {
  return reduceReading(state, ended(state), e);
}

const lines = (effects: ReadingEffect[]) => effects.filter((x) => x.kind === 'line').map((x) => x.clips);
const reads = (effects: ReadingEffect[]) => effects.filter((x) => x.kind === 'read');

/** Стартует задание и доводит до состояния «ждём ход ребёнка». */
function ready(e: ReadingEnv, cursor = 0): ReadingState {
  let r = startItem(e, cursor);
  let guard = 0;
  while ((r.state as { stage: string }).stage !== 'ready' && guard++ < 10) r = end(r.state, e);
  return r.state;
}

const blend = (s: ReadingState) => s as BlendState;

describe('startItem', () => {
  it('«звуки»: ищем букву — фраза и звук буквы', () => {
    const e = sounds(['М', 'С']);
    const { state, effects } = startItem(e, 0);
    expect(state).toMatchObject({
      phase: 'find',
      cursor: 0,
      letter: 'М',
      stage: 'intro',
      hint: false,
      usedHelp: false,
    });
    expect(effects).toEqual([{ kind: 'line', clips: ['phrase-find-letter', 'sound-m'], seq: state.seq }]);
  });

  it('курсор идёт по кругу, в том числе назад', () => {
    const e = sounds(['М', 'С', 'А']);
    expect(startItem(e, 3).state).toMatchObject({ cursor: 0, letter: 'М' });
    expect(startItem(e, 4).state).toMatchObject({ cursor: 1, letter: 'С' });
    expect(startItem(e, -1).state).toMatchObject({ cursor: 2, letter: 'А' });
  });

  it('seq растёт при каждом старте', () => {
    const e = sounds(['М']);
    expect(startItem(e, 0, 5).state.seq).toBe(6);
  });

  it('«слоги» без образца: «давай прочитаем»', () => {
    const e = syllables(['МА', 'СА']);
    const { state, effects } = startItem(e, 1);
    expect(state).toMatchObject({ phase: 'blend', syllables: ['СА'], word: null, merged: 0, stage: 'intro' });
    expect(effects).toEqual([{ kind: 'line', clips: ['phrase-lets-read'], seq: state.seq }]);
  });

  it('«слоги» с образцом: «послушай»', () => {
    const { effects } = startItem(syllables(['МА'], true), 0);
    expect(lines(effects)).toEqual([['phrase-listen']]);
  });

  it('«пары гласных» читаются как слоги', () => {
    const e = env({ kind: 'vowel-pairs', syllables: ['АУ', 'УА'] });
    expect(itemsOf(e.step)).toEqual(['АУ', 'УА']);
    expect(startItem(e, 1).state).toMatchObject({ phase: 'blend', syllables: ['УА'], word: null });
  });

  it('«слова»: слоги и слово берутся из пака', () => {
    const { state } = startItem(words(['ЛАПА']), 0);
    expect(state).toMatchObject({ phase: 'blend', syllables: ['ЛА', 'ПА'], word: 'ЛАПА' });
  });
});

describe('поиск буквы', () => {
  const e = sounds(['М', 'С', 'Л']);
  const start = () => startItem(e, 0).state;

  it('конец вступления — ждём ответ', () => {
    expect(end(start(), e).state).toMatchObject({ stage: 'ready' });
  });

  it('устаревший seq игнорируется', () => {
    const s = start();
    const r = reduceReading(s, { type: 'lineEnded', seq: s.seq - 1 }, e);
    expect(r.state).toBe(s);
    expect(r.effects).toEqual([]);
  });

  it('верная буква: звук буквы → похвала → следующая буква с отметкой «чисто»', () => {
    const s = ready(e);
    const a = reduceReading(s, { type: 'letterKey', char: 'М' }, e);
    expect(a.state).toMatchObject({ stage: 'answer' });
    expect(a.effects).toEqual([{ kind: 'line', clips: ['sound-m'], seq: a.state.seq }]);

    const b = end(a.state, e);
    expect(b.state).toMatchObject({ stage: 'praise' });
    expect(b.effects).toEqual([{ kind: 'line', clips: ['phrase-well-done'], seq: b.state.seq }]);

    const c = end(b.state, e);
    expect(c.state).toMatchObject({ phase: 'find', cursor: 1, letter: 'С', stage: 'intro', usedHelp: false });
    expect(c.effects[0]).toEqual({ kind: 'read', clean: true });
    expect(lines(c.effects)).toEqual([['phrase-find-letter', 'sound-s']]);
  });

  it('буква нажата во время вступления тоже засчитывается', () => {
    const a = reduceReading(start(), { type: 'letterKey', char: 'М' }, e);
    expect(a.state).toMatchObject({ stage: 'answer' });
  });

  it('неверная буква: подсказка, помощь, её собственный звук', () => {
    const { state, effects } = reduceReading(ready(e), { type: 'letterKey', char: 'С' }, e);
    expect(state).toMatchObject({ stage: 'ready', hint: true, usedHelp: true });
    expect(effects).toEqual([{ kind: 'say', clip: 'sound-s' }]);
  });

  it('неверный взрывной согласный звука не имеет', () => {
    const { state, effects } = reduceReading(ready(e), { type: 'letterKey', char: 'П' }, e);
    expect(state).toMatchObject({ hint: true, usedHelp: true });
    expect(effects).toEqual([]);
  });

  it('после ошибки задание засчитывается не «чисто»', () => {
    const s = ready(e);
    const { effects } = run(
      [
        { type: 'letterKey', char: 'С' },
        { type: 'letterKey', char: 'М' },
      ],
      e,
      s,
    );
    expect(effects).toEqual(expect.not.arrayContaining([expect.objectContaining({ kind: 'read' })]));
    const a = reduceReading(
      reduceReading(s, { type: 'letterKey', char: 'С' }, e).state,
      { type: 'letterKey', char: 'М' },
      e,
    );
    const done = end(end(a.state, e).state, e);
    expect(reads(done.effects)).toEqual([{ kind: 'read', clean: false }]);
  });

  it('помощь не переносится на следующую букву', () => {
    const s = reduceReading(ready(e), { type: 'letterKey', char: 'С' }, e).state;
    const a = reduceReading(s, { type: 'letterKey', char: 'М' }, e).state;
    const next = end(end(a, e).state, e).state;
    expect(next).toMatchObject({ usedHelp: false, hint: false });
  });

  it('нажатия во время ответа и похвалы игнорируются', () => {
    const answer = reduceReading(ready(e), { type: 'letterKey', char: 'М' }, e).state;
    expect(reduceReading(answer, { type: 'letterKey', char: 'С' }, e)).toEqual({ state: answer, effects: [] });
    const praise = end(answer, e).state;
    expect(reduceReading(praise, { type: 'letterKey', char: 'М' }, e)).toEqual({ state: praise, effects: [] });
  });

  it('пауза в ожидании: подсказка и звук один раз', () => {
    const s = ready(e);
    const a = reduceReading(s, { type: 'pause' }, e);
    expect(a.state).toMatchObject({ hint: true, usedHelp: true });
    expect(a.effects).toEqual([{ kind: 'say', clip: 'sound-m' }]);
    const b = reduceReading(a.state, { type: 'pause' }, e);
    expect(b.state).toBe(a.state);
    expect(b.effects).toEqual([]);
  });

  it('пауза не в ожидании ничего не делает', () => {
    const s = start();
    expect(reduceReading(s, { type: 'pause' }, e)).toEqual({ state: s, effects: [] });
  });

  it('события слияния в поиске буквы игнорируются', () => {
    const s = ready(e);
    for (const event of [{ type: 'dragStart' }, { type: 'merge' }, { type: 'next' }] as ReadingEvent[]) {
      expect(reduceReading(s, event, e)).toEqual({ state: s, effects: [] });
    }
  });

  it('последняя буква переходит к первой', () => {
    const last = startItem(e, 2).state;
    const done = run([ended(last)], e, last).state;
    const a = reduceReading(done, { type: 'letterKey', char: 'Л' }, e).state;
    const next = end(end(a, e).state, e).state;
    expect(next).toMatchObject({ cursor: 0, letter: 'М' });
  });
});

describe('слияние слога с образцом', () => {
  const e = syllables(['МА', 'СА'], true);

  it('вступление → слияние → чёткий слог → «теперь ты» → ждём', () => {
    let r = startItem(e, 0);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'demo' });
    expect(lines(r.effects)).toEqual([['blend-ma']]);

    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'demoSay' });
    expect(lines(r.effects)).toEqual([['syl-ma']]);

    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'yourTurn' });
    expect(lines(r.effects)).toEqual([['phrase-your-turn']]);

    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'ready' });
    expect(r.effects).toEqual([]);
  });

  it('у слога без протяжного слияния образец идёт с пустой репликой', () => {
    const r = end(startItem(syllables(['ПА'], true), 0).state, syllables(['ПА'], true));
    expect(r.state).toMatchObject({ stage: 'demo' });
    expect(lines(r.effects)).toEqual([[]]);
  });

  it('устаревший seq в образце игнорируется', () => {
    const s = startItem(e, 0).state;
    const r = reduceReading(s, { type: 'lineEnded', seq: s.seq + 1 }, e);
    expect(r.state).toBe(s);
  });
});

describe('слияние слога без образца', () => {
  const e = syllables(['МА', 'СА']);

  it('вступление сразу ведёт к ожиданию', () => {
    const r = end(startItem(e, 0).state, e);
    expect(r.state).toMatchObject({ stage: 'ready' });
    expect(r.effects).toEqual([]);
  });

  it('dragStart: звучит слияние, стадия «тянет»', () => {
    const r = reduceReading(ready(e), { type: 'dragStart' }, e);
    expect(r.state).toMatchObject({ stage: 'dragging', hint: false, pauses: 0 });
    expect(r.effects).toEqual([{ kind: 'say', clip: 'blend-ma' }]);
  });

  it('dragStart вне «ready» игнорируется', () => {
    const s = startItem(e, 0).state;
    expect(reduceReading(s, { type: 'dragStart' }, e)).toEqual({ state: s, effects: [] });
  });

  it('dragCancel: голос останавливается, снова ждём', () => {
    const dragging = reduceReading(ready(e), { type: 'dragStart' }, e).state;
    const r = reduceReading(dragging, { type: 'dragCancel' }, e);
    expect(r.state).toMatchObject({ stage: 'ready' });
    expect(r.effects).toEqual([{ kind: 'stopVoice' }]);
  });

  it('dragCancel без перетаскивания ничего не делает', () => {
    const s = ready(e);
    expect(reduceReading(s, { type: 'dragCancel' }, e)).toEqual({ state: s, effects: [] });
  });

  it('слияние → чёткий слог → похвала → следующее задание, «чисто»', () => {
    const dragging = reduceReading(ready(e), { type: 'dragStart' }, e).state;
    const m = reduceReading(dragging, { type: 'merge' }, e);
    expect(m.state).toMatchObject({ stage: 'say' });
    expect(lines(m.effects)).toEqual([['syl-ma']]);
    expect(m.effects).toContainEqual({ kind: 'syllableActivity', syllable: 'МА', activity: 'merged' });

    const p = end(m.state, e);
    expect(p.state).toMatchObject({ stage: 'praise', merged: 1 });
    expect(lines(p.effects)).toEqual([['phrase-well-done']]);

    const n = end(p.state, e);
    expect(n.effects[0]).toEqual({ kind: 'read', clean: true });
    expect(n.state).toMatchObject({ phase: 'blend', cursor: 1, syllables: ['СА'], stage: 'intro', merged: 0 });
    expect(lines(n.effects)).toEqual([['phrase-lets-read']]);
  });

  it('merge прямо из «ready» (быстрый ребёнок без dragStart) работает', () => {
    const r = reduceReading(ready(e), { type: 'merge' }, e);
    expect(r.state).toMatchObject({ stage: 'say' });
    expect(lines(r.effects)).toEqual([['syl-ma']]);
  });

  it('merge в других стадиях игнорируется', () => {
    const s = startItem(e, 0).state;
    expect(reduceReading(s, { type: 'merge' }, e)).toEqual({ state: s, effects: [] });
    const say = reduceReading(ready(e), { type: 'merge' }, e).state;
    expect(reduceReading(say, { type: 'merge' }, e)).toEqual({ state: say, effects: [] });
  });

  it('dragStart у слога без слияния (ПА) не даёт звука, но стадия меняется', () => {
    const pa = syllables(['ПА']);
    const r = reduceReading(ready(pa), { type: 'dragStart' }, pa);
    expect(r.state).toMatchObject({ stage: 'dragging' });
    expect(r.effects).toEqual([]);
  });

  it('вторая пауза: буква едет сама, помощь учтена, после слога — не «чисто»', () => {
    const s = ready(e);
    const first = reduceReading(s, { type: 'pause' }, e);
    expect(first.state).toMatchObject({ stage: 'ready', hint: true, pauses: 1, usedHelp: false });
    expect(first.effects).toContainEqual({ kind: 'syllableActivity', syllable: 'МА', activity: 'hints' });

    const second = reduceReading(first.state, { type: 'pause' }, e);
    expect(second.state).toMatchObject({ stage: 'auto', usedHelp: true, hint: false });
    expect(lines(second.effects)).toEqual([['blend-ma']]);
    expect(second.effects).toContainEqual({ kind: 'syllableActivity', syllable: 'МА', activity: 'automatic' });

    const say = end(second.state, e);
    expect(say.state).toMatchObject({ stage: 'say' });
    expect(lines(say.effects)).toEqual([['syl-ma']]);

    const praise = end(say.state, e);
    const next = end(praise.state, e);
    expect(reads(next.effects)).toEqual([{ kind: 'read', clean: false }]);
    expect(next.state).toMatchObject({ usedHelp: false, pauses: 0 });
  });

  it('учебный образец не записывает подсказку или автоматическое чтение', () => {
    const e = syllables(['МА'], true);
    const demo = end(startItem(e, 0).state, e);
    expect(demo.effects.some((effect) => effect.kind === 'syllableActivity')).toBe(false);
    const clearSyllable = end(demo.state, e);
    expect(clearSyllable.effects.some((effect) => effect.kind === 'syllableActivity')).toBe(false);
  });

  it('автослияние у слога без протяжного клипа идёт с пустой репликой', () => {
    const pa = syllables(['ПА']);
    const s = run([{ type: 'pause' }, { type: 'pause' }], pa, ready(pa));
    expect(s.state).toMatchObject({ stage: 'auto', usedHelp: true });
    expect(lines(s.effects)).toEqual([[]]);
  });

  it('пауза не в «ready» игнорируется', () => {
    const dragging = reduceReading(ready(e), { type: 'dragStart' }, e).state;
    expect(reduceReading(dragging, { type: 'pause' }, e)).toEqual({ state: dragging, effects: [] });
  });

  it('dragStart сбрасывает подсказку и счётчик пауз', () => {
    const hinted = reduceReading(ready(e), { type: 'pause' }, e).state;
    const r = reduceReading(hinted, { type: 'dragStart' }, e);
    expect(r.state).toMatchObject({ hint: false, pauses: 0 });
  });

  it('подсказка без автослияния не портит «чистоту»', () => {
    const hinted = reduceReading(ready(e), { type: 'pause' }, e).state;
    const done = run([{ type: 'dragStart' }, { type: 'merge' }], e, hinted).state;
    const next = end(end(done, e).state, e);
    expect(reads(next.effects)).toEqual([{ kind: 'read', clean: true }]);
  });
});

describe('нажатие на букву слога', () => {
  const e = syllables(['МА', 'ПА']);

  it('гласная и тянущаяся согласная звучат', () => {
    const s = ready(e);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 0, letter: 0 }, e).effects).toEqual([
      { kind: 'say', clip: 'sound-m' },
    ]);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 0, letter: 1 }, e).effects).toEqual([
      { kind: 'say', clip: 'sound-a' },
    ]);
  });

  it('взрывная согласная не звучит', () => {
    const pa = syllables(['ПА']);
    const s = ready(pa);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 0, letter: 0 }, pa)).toEqual({ state: s, effects: [] });
  });

  it('несуществующая буква игнорируется', () => {
    const s = ready(e);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 3, letter: 0 }, e).effects).toEqual([]);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 0, letter: 5 }, e).effects).toEqual([]);
  });

  it('при перетаскивании игнорируется', () => {
    const dragging = reduceReading(ready(e), { type: 'dragStart' }, e).state;
    expect(reduceReading(dragging, { type: 'tapLetter', syllable: 0, letter: 0 }, e)).toEqual({
      state: dragging,
      effects: [],
    });
  });

  it('состояние не меняется', () => {
    const s = ready(e);
    expect(reduceReading(s, { type: 'tapLetter', syllable: 0, letter: 0 }, e).state).toBe(s);
  });
});

describe('слова', () => {
  it('многосложное слово: после последнего слога — слово целиком, затем похвала', () => {
    const e = words(['ЛАПА', 'ВАЗА']);
    let state = ready(e);
    // первый слог
    let r = reduceReading(state, { type: 'merge' }, e);
    expect(lines(r.effects)).toEqual([['syl-la']]);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'ready', merged: 1, hint: false, pauses: 0 });
    expect(r.effects).toEqual([]);
    // второй слог: «па» без протяжного слияния — merge из ready
    state = r.state;
    r = reduceReading(state, { type: 'merge' }, e);
    expect(lines(r.effects)).toEqual([['syl-pa']]);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'word', merged: 2 });
    expect(lines(r.effects)).toEqual([['word-lapa']]);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'praise' });
    expect(lines(r.effects)).toEqual([['phrase-well-done']]);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ cursor: 1, word: 'ВАЗА', merged: 0, stage: 'intro' });
    expect(r.effects[0]).toEqual({ kind: 'read', clean: true });
  });

  it('активный слог — второй: dragStart тянет его слияние', () => {
    const e = words(['ЛИСА']);
    const afterFirst = end(reduceReading(ready(e), { type: 'merge' }, e).state, e).state;
    const r = reduceReading(afterFirst, { type: 'dragStart' }, e);
    expect(r.effects).toEqual([{ kind: 'say', clip: 'blend-sa' }]);
  });

  it.each([
    ['ЛИСА', 'fox', ['syl-li', 'syl-sa']],
    ['СОВА', 'owl', ['syl-so', 'syl-va']],
    ['МИША', 'bear', ['syl-mi', 'syl-sha']],
  ])('слово «%s» — имя контакта %s: чтение зачтено и звонок', (word, contactId, clips) => {
    expect(pack.contacts.find((c) => c.id === contactId)?.word).toBe(word);
    const e = words([word, 'ВАЗА']);
    let r = reduceReading(ready(e), { type: 'merge' }, e);
    expect(lines(r.effects)).toEqual([[clips[0]]]);
    r = end(r.state, e);
    r = reduceReading(r.state, { type: 'merge' }, e);
    expect(lines(r.effects)).toEqual([[clips[1]]]);
    r = end(r.state, e);
    expect(lines(r.effects)).toEqual([[`word-${word === 'ЛИСА' ? 'lisa' : word === 'СОВА' ? 'sova' : 'misha'}`]]);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'calling' });
    expect(r.effects).toEqual([
      { kind: 'read', clean: true },
      { kind: 'call', contactId },
    ]);
  });

  it('после звонка «next» ведёт к следующему заданию без второго «read»', () => {
    const e = words(['ЛИСА', 'ВАЗА']);
    let r: ReadingResult = { state: ready(e), effects: [] };
    r = reduceReading(r.state, { type: 'merge' }, e);
    r = end(r.state, e);
    r = reduceReading(r.state, { type: 'merge' }, e);
    r = end(r.state, e);
    r = end(r.state, e);
    expect(r.state).toMatchObject({ stage: 'calling' });
    const next = reduceReading(r.state, { type: 'next' }, e);
    expect(next.state).toMatchObject({ phase: 'blend', cursor: 1, word: 'ВАЗА', stage: 'intro' });
    expect(reads(next.effects)).toEqual([]);
    expect(lines(next.effects)).toEqual([['phrase-lets-read']]);
  });

  it('во время звонка конец строки и «next» вне звонка не двигают задание', () => {
    const e = words(['ЛИСА', 'ВАЗА']);
    const s = ready(e);
    expect(reduceReading(s, { type: 'next' }, e)).toEqual({ state: s, effects: [] });
    const calling: BlendState = { ...blend(s), merged: 2, stage: 'calling' };
    expect(reduceReading(calling, ended(calling), e)).toEqual({ state: calling, effects: [] });
  });

  it('помощь в слове: звонок и «read» не «чисто»', () => {
    const e = words(['СОВА']);
    let r: ReadingResult = { state: ready(e), effects: [] };
    r = reduceReading(r.state, { type: 'pause' }, e);
    r = reduceReading(r.state, { type: 'pause' }, e);
    expect(r.state).toMatchObject({ stage: 'auto', usedHelp: true });
    r = end(r.state, e); // say
    r = end(r.state, e); // второй слог, ready
    expect(r.state).toMatchObject({ stage: 'ready', merged: 1 });
    r = reduceReading(r.state, { type: 'merge' }, e);
    r = end(r.state, e);
    r = end(r.state, e);
    expect(r.effects).toEqual([
      { kind: 'read', clean: false },
      { kind: 'call', contactId: 'owl' },
    ]);
  });

  it('односложное закрытое слово КОТ: слог — это клип слова, сразу звонок', () => {
    expect(pack.syllables.some((s) => s.text === 'КОТ')).toBe(false);
    const e = words(['КОТ', 'ДОМ']);
    const s = ready(e);
    const drag = reduceReading(s, { type: 'dragStart' }, e);
    expect(drag.state).toMatchObject({ stage: 'dragging' });
    expect(drag.effects).toEqual([]);

    const m = reduceReading(drag.state, { type: 'merge' }, e);
    expect(lines(m.effects)).toEqual([['word-kot']]);
    const done = end(m.state, e);
    expect(done.state).toMatchObject({ stage: 'calling' });
    expect(done.effects).toEqual([
      { kind: 'read', clean: true },
      { kind: 'call', contactId: 'cat' },
    ]);
    const next = reduceReading(done.state, { type: 'next' }, e);
    expect(next.state).toMatchObject({ cursor: 1, word: 'ДОМ' });
    expect(reads(next.effects)).toEqual([]);
  });

  it('односложное слово не контакт (ДОМ): слово-слог, затем похвала без отдельной стадии «слово»', () => {
    const e = words(['ДОМ', 'СОК']);
    const m = reduceReading(ready(e), { type: 'merge' }, e);
    expect(lines(m.effects)).toEqual([['word-dom']]);
    const p = end(m.state, e);
    expect(p.state).toMatchObject({ stage: 'praise' });
    expect(lines(p.effects)).toEqual([['phrase-well-done']]);
    const n = end(p.state, e);
    expect(n.effects[0]).toEqual({ kind: 'read', clean: true });
    expect(n.state).toMatchObject({ cursor: 1, word: 'СОК' });
  });

  it('слово с образцом КОТ: образец идёт с пустой репликой, затем клип слова', () => {
    const e = words(['КОТ'], true);
    let r = end(startItem(e, 0).state, e);
    expect(lines(r.effects)).toEqual([[]]);
    r = end(r.state, e);
    expect(lines(r.effects)).toEqual([['word-kot']]);
  });

  it('dragStart для ПА без слияния звука не даёт', () => {
    const e = words(['ЛАПА']);
    const afterFirst = end(reduceReading(ready(e), { type: 'merge' }, e).state, e).state;
    expect(reduceReading(afterFirst, { type: 'dragStart' }, e).effects).toEqual([]);
  });

  it('последнее слово ступени переходит к первому', () => {
    const e = words(['ВАЗА', 'ЛАПА']);
    const r = run([ended(startItem(e, 1).state)], e, startItem(e, 1).state);
    let st = r.state;
    for (const ev of ['merge', 'end', 'merge', 'end', 'end', 'end'] as const) {
      st = reduceReading(st, ev === 'end' ? ended(st) : { type: ev }, e).state;
    }
    expect(st).toMatchObject({ cursor: 0, word: 'ВАЗА', stage: 'intro' });
  });
});

describe('полные прогоны', () => {
  /** Проходит задание образцово: ждём ход — сливаем; пока не получим «read». */
  function happyItem(e: ReadingEnv, cursor: number) {
    let r = startItem(e, cursor);
    const effects: ReadingEffect[] = [...r.effects];
    for (let i = 0; i < 40; i++) {
      const stage = (r.state as { stage: string }).stage;
      let event: ReadingEvent;
      if (stage === 'calling') {
        event = { type: 'next' };
      } else if (stage === 'ready') {
        event =
          r.state.phase === 'find' ? { type: 'letterKey', char: (r.state as FindState).letter } : { type: 'merge' };
      } else {
        event = ended(r.state);
      }
      r = reduceReading(r.state, event, e);
      effects.push(...r.effects);
      if (effects.some((x) => x.kind === 'read')) break;
    }
    return effects;
  }

  const steps = pack.ladders.reading;

  it.each(steps.map((step, i) => [i, step] as const))('ступень %i запускается и проходится', (_i, step) => {
    for (const demo of [false, true]) {
      const e = env(step, demo);
      const items = itemsOf(step);
      for (let c = 0; c < items.length; c++) {
        const effects = happyItem(e, c);
        expect(reads(effects)).toEqual([{ kind: 'read', clean: true }]);
      }
    }
  });
});

// Список mp3 из public/audio (только имена, файлы не загружаются).
const audioFiles = new Set(Object.keys(import.meta.glob('/public/audio/*.mp3', { query: '?url' })));

/** Клипы, которых может не быть среди файлов: фраза «Теперь ты!» ещё может быть не озвучена. */
const EXEMPT = new Set(['phrase-your-turn']);

function clipsOf(effects: ReadingEffect[]): string[] {
  return effects.flatMap((x) => (x.kind === 'line' ? x.clips : x.kind === 'say' ? [x.clip] : []));
}

function playThrough(e: ReadingEnv, cursor: number): ReadingEffect[] {
  let r = startItem(e, cursor);
  const effects = [...r.effects];
  for (let i = 0; i < 40 && !effects.some((x) => x.kind === 'read'); i++) {
    const stage = (r.state as { stage: string }).stage;
    let event: ReadingEvent;
    if (stage === 'calling') event = { type: 'next' };
    else if (stage === 'ready')
      event = r.state.phase === 'find' ? { type: 'letterKey', char: (r.state as FindState).letter } : { type: 'merge' };
    else event = { type: 'lineEnded', seq: r.state.seq };
    r = reduceReading(r.state, event, e);
    effects.push(...r.effects);
  }
  return effects;
}

describe('клипы автомата чтения', () => {
  it.each(pack.ladders.reading.map((step: ReadingStep, i: number) => [i, step] as [number, ReadingStep]))(
    'ступень %i: все клипы образцового прогона есть в public/audio',
    (_i, step) => {
      const missing = new Set<string>();
      for (const demo of [false, true]) {
        const e: ReadingEnv = { pack, step, demo };
        for (let c = 0; c < itemsOf(step).length; c++) {
          for (const clip of clipsOf(playThrough(e, c))) {
            if (EXEMPT.has(clip)) continue;
            if (!audioFiles.has(`/public/audio/${clip}.mp3`)) missing.add(clip);
          }
        }
      }
      expect([...missing]).toEqual([]);
    },
  );
});
