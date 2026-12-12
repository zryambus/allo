// Виды персонажей и их состояния (отдельно от компонента — для fast refresh).
export type Species = 'cat' | 'dog' | 'bear' | 'fox' | 'owl' | 'bunny';
export const SPECIES: readonly Species[] = ['cat', 'dog', 'bear', 'fox', 'owl', 'bunny'];

/** idle — ждёт (моргает), talking — говорит (рот двигается), waving — машет лапкой. */
export type Mood = 'idle' | 'talking' | 'waving';
export const MOODS: readonly Mood[] = ['idle', 'talking', 'waving'];

export const SPECIES_NAMES: Record<Species, string> = {
  cat: 'Котик',
  dog: 'Собачка',
  bear: 'Мишка',
  fox: 'Лиса',
  owl: 'Сова',
  bunny: 'Зайка',
};
