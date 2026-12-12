// Контент игры для браузера: разобранный и проверенный пак + id клипов.
import ruPack from './packs/ru.json';
import { parsePack } from './schema.ts';

export const pack = parsePack(ruPack);

export {
  clipId,
  contactLines,
  slug,
  buildManifest,
  incomingCallers,
  type ClipSpec,
  type ClipSource,
  type IncomingCaller,
} from './clips.ts';
export { parsePack } from './schema.ts';
export type {
  Character,
  Contact,
  DialingStep,
  Lang,
  Letter,
  Lines,
  LineKind,
  Pack,
  ReadingStep,
  Syllable,
  Voice,
  Word,
} from './schema.ts';

/** Номер контакта на ступени с длиной length: первые length цифр. */
export function numberAt(contact: { number: string }, length: number): string {
  return contact.number.slice(0, length);
}
