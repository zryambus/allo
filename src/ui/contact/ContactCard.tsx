import { Character, type Species } from '../character/Character';
import { usePress } from '../usePress';
import styles from './ContactCard.module.css';

export interface ContactCardProps {
  species: Species;
  /** Имя для взрослых и скринридера; ребёнку его прочитает голос. */
  name: string;
  /** Номер или слово-имя, которое показывается на карточке (режимы «Номер» и «Буквы»). */
  caption?: string;
  selected?: boolean;
  onPress?: () => void;
}

export function ContactCard({ species, name, caption, selected = false, onPress }: ContactCardProps) {
  const { pressed, handlers } = usePress(onPress);
  return (
    <button
      type="button"
      className={styles.card}
      data-selected={selected || undefined}
      data-pressed={pressed || undefined}
      aria-label={name}
      aria-pressed={selected}
      {...handlers}
    >
      <Character portrait species={species} size="100%" className={styles.avatar} />
      {caption && <span className={styles.caption}>{caption}</span>}
    </button>
  );
}
