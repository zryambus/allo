import { z } from 'zod';
import { pack } from '../../content';

const KEY = 'allo.settings.v1';
export const SESSION_MINUTES = [5, 10, 15, 20, 30] as const;
export const ladderSizes = {
  dialing: pack.ladders.dialing.length,
  reading: pack.ladders.reading.length,
  incoming: 2,
};

const fixed = (count: number) =>
  z
    .number()
    .int()
    .min(0)
    .max(count - 1)
    .nullable()
    .catch(null);
const schema = z.object({
  digits: z.boolean().catch(true),
  letters: z.boolean().catch(true),
  incoming: z.boolean().catch(true),
  volume: z.number().min(0).max(1).catch(1),
  minutes: z.literal(SESSION_MINUTES).nullable().catch(null),
  dialingStep: fixed(ladderSizes.dialing),
  readingStep: fixed(ladderSizes.reading),
  incomingStep: fixed(ladderSizes.incoming),
});

export type Settings = z.infer<typeof schema>;
export const defaultSettings = schema.parse({});

export function loadSettings(storage?: Pick<Storage, 'getItem'>): Settings {
  try {
    const raw = (storage ?? globalThis.localStorage).getItem(KEY);
    if (!raw) return defaultSettings;
    const parsed = schema.parse(JSON.parse(raw));
    return parsed.digits || parsed.letters ? parsed : { ...parsed, digits: true };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Игра продолжает работать, если хранилище недоступно.
  }
}
