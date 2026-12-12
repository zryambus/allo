import { useId, type ReactNode } from 'react';
import styles from './Character.module.css';
import { type Mood, type Species, SPECIES_NAMES } from './species';

// Свои простые персонажи-заглушки (плоский SVG). Финальная графика — этап 8;
// интерфейс компонента (species + mood) должен сохраниться.

export type { Mood, Species };

interface Look {
  fur: string;
  muzzle: string;
  inner: string;
  ears: ReactNode;
}

const DARK = '#3a2f1a';

const LOOKS: Record<Species, Look> = {
  cat: {
    fur: '#a7b0bd',
    muzzle: '#eef1f5',
    inner: '#f5b5c0',
    ears: (
      <>
        <path d="M46 78 L56 22 L94 56 Z" fill="#a7b0bd" />
        <path d="M58 64 L62 38 L82 56 Z" fill="#f5b5c0" />
        <path d="M154 78 L144 22 L106 56 Z" fill="#a7b0bd" />
        <path d="M142 64 L138 38 L118 56 Z" fill="#f5b5c0" />
      </>
    ),
  },
  dog: {
    fur: '#d4a373',
    muzzle: '#f3dfc6',
    inner: '#8a5a35',
    ears: (
      <>
        <ellipse cx="44" cy="100" rx="20" ry="40" fill="#8a5a35" transform="rotate(18 44 100)" />
        <ellipse cx="156" cy="100" rx="20" ry="40" fill="#8a5a35" transform="rotate(-18 156 100)" />
      </>
    ),
  },
  bear: {
    fur: '#a0704a',
    muzzle: '#e0bf98',
    inner: '#e0bf98',
    ears: (
      <>
        <circle cx="56" cy="54" r="24" fill="#a0704a" />
        <circle cx="56" cy="54" r="12" fill="#e0bf98" />
        <circle cx="144" cy="54" r="24" fill="#a0704a" />
        <circle cx="144" cy="54" r="12" fill="#e0bf98" />
      </>
    ),
  },
  fox: {
    fur: '#f08a3c',
    muzzle: '#ffffff',
    inner: '#3a2f1a',
    ears: (
      <>
        <path d="M44 82 L50 18 L96 58 Z" fill="#f08a3c" />
        <path d="M50 18 L46 42 L66 36 Z" fill="#3a2f1a" />
        <path d="M156 82 L150 18 L104 58 Z" fill="#f08a3c" />
        <path d="M150 18 L154 42 L134 36 Z" fill="#3a2f1a" />
      </>
    ),
  },
  owl: {
    fur: '#9b7bb5',
    muzzle: '#f4ecd9',
    inner: '#f6a531',
    ears: (
      <>
        <path d="M48 70 L52 30 L80 54 Z" fill="#7d5f98" />
        <path d="M152 70 L148 30 L120 54 Z" fill="#7d5f98" />
      </>
    ),
  },
  bunny: {
    fur: '#ece6f2',
    muzzle: '#ffffff',
    inner: '#f5b5c0',
    ears: (
      <>
        <ellipse cx="74" cy="34" rx="15" ry="38" fill="#ece6f2" />
        <ellipse cx="74" cy="36" rx="7" ry="28" fill="#f5b5c0" />
        <ellipse cx="126" cy="34" rx="15" ry="38" fill="#ece6f2" />
        <ellipse cx="126" cy="36" rx="7" ry="28" fill="#f5b5c0" />
      </>
    ),
  },
};

export interface CharacterProps {
  species: Species;
  mood?: Mood;
  /** Размер в CSS (ширина = высота). */
  size?: string;
  /** Скрыть внешность (входящий звонок: «кто же это?»). */
  hidden?: boolean;
  className?: string;
}

export function Character({ species, mood = 'idle', size = '160px', hidden = false, className }: CharacterProps) {
  const look = LOOKS[species];
  const owl = species === 'owl';
  // Силуэт — SVG-фильтром: CSS filter на элементах SVG не работает в WebKit (iOS).
  const silhouette = `silhouette-${useId().replace(/:/g, '')}`;
  const filter = hidden ? `url(#${silhouette})` : undefined;
  return (
    <svg
      viewBox="0 0 200 200"
      className={[styles.character, className].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      data-mood={mood}
      data-hidden={hidden || undefined}
      role="img"
      aria-label={hidden ? 'Кто-то звонит' : SPECIES_NAMES[species]}
    >
      {hidden && (
        <defs>
          <filter id={silhouette}>
            <feFlood floodColor="#5a4a1e" floodOpacity="0.25" />
            <feComposite in2="SourceAlpha" operator="in" />
          </filter>
        </defs>
      )}
      <g className={styles.body} filter={filter}>
        {look.ears}
        <circle cx="100" cy="108" r="64" fill={look.fur} />

        {owl ? (
          <>
            {/* Сова: большие глаза-блюдца и клюв вместо мордочки. */}
            <circle cx="76" cy="100" r="24" fill={look.muzzle} />
            <circle cx="124" cy="100" r="24" fill={look.muzzle} />
            <g className={styles.eyes}>
              <circle cx="76" cy="100" r="10" fill={DARK} />
              <circle cx="124" cy="100" r="10" fill={DARK} />
              <circle cx="79" cy="96" r="3.5" fill="#fff" />
              <circle cx="127" cy="96" r="3.5" fill="#fff" />
            </g>
            <path d="M92 122 L108 122 L100 136 Z" fill={look.inner} />
          </>
        ) : (
          <>
            <ellipse cx="100" cy="136" rx="36" ry="26" fill={look.muzzle} />
            <g className={styles.eyes}>
              <circle cx="78" cy="102" r="8" fill={DARK} />
              <circle cx="122" cy="102" r="8" fill={DARK} />
              <circle cx="80.5" cy="99" r="2.6" fill="#fff" />
              <circle cx="124.5" cy="99" r="2.6" fill="#fff" />
            </g>
            <ellipse cx="100" cy="124" rx="8" ry="6" fill={DARK} />
          </>
        )}

        <circle cx="62" cy="128" r="9" fill="#ff8fa3" opacity="0.45" />
        <circle cx="138" cy="128" r="9" fill="#ff8fa3" opacity="0.45" />

        {mood === 'talking' ? (
          <ellipse className={styles.mouthTalk} cx="100" cy={owl ? 146 : 142} rx="9" ry="7" fill="#7a2f2f" />
        ) : (
          <path
            d={owl ? 'M90 146 Q100 154 110 146' : 'M88 138 Q100 150 112 138'}
            fill="none"
            stroke={DARK}
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
      </g>

      {mood === 'waving' && (
        <g className={styles.paw} filter={filter}>
          <circle cx="170" cy="150" r="18" fill={look.fur} />
          <circle cx="164" cy="140" r="4" fill={look.muzzle} />
          <circle cx="172" cy="137" r="4" fill={look.muzzle} />
          <circle cx="180" cy="142" r="4" fill={look.muzzle} />
        </g>
      )}
    </svg>
  );
}
