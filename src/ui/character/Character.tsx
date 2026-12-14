import { useId, type ReactNode } from 'react';
import styles from './Character.module.css';
import { type Mood, type Species, SPECIES_NAMES } from './species';

export type { Mood, Species };

export interface CharacterProps {
  species: Species;
  mood?: Mood;
  size?: string;
  hidden?: boolean;
  className?: string;
  /** На карточках видна мордочка, во время звонка — весь зверёк с трубкой. */
  portrait?: boolean;
}

const coats = {
  cat: { light: '#c3c0e0', shade: '#7774a3', inner: '#514970', bib: '#faf5ef' },
  dog: { light: '#ffe9bd', shade: '#e39d56', inner: '#86452b', bib: '#fff2d6' },
  bear: { light: '#edab68', shade: '#b45b32', inner: '#8e402a', bib: '#ffdfac' },
  fox: { light: '#ffb03f', shade: '#dc592a', inner: '#983721', bib: '#fff3d9' },
  owl: { light: '#ad98ee', shade: '#7154ab', inner: '#513579', bib: '#fff3d9' },
  bunny: { light: '#fffef9', shade: '#e4d3c7', inner: '#fa9e9b', bib: '#fffdfb' },
} satisfies Record<Species, Record<string, string>>;

type Paint = (typeof coats)[Species] & { fur: string };

function Pair({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(320 0) scale(-1 1)">{children}</g>
    </>
  );
}

function Ears({ species, paint: { fur, inner } }: { species: Species; paint: Paint }) {
  switch (species) {
    case 'bear':
      return (
        <Pair>
          <circle cx="79" cy="96" r="41" fill={fur} />
          <circle cx="79" cy="97" r="24" fill={inner} />
          <circle cx="79" cy="102" r="18" fill="#db8560" />
        </Pair>
      );
    case 'bunny':
      return (
        <Pair>
          <g transform="rotate(-16 106 84)">
            <ellipse cx="106" cy="84" rx="32" ry="81" fill={fur} />
            <ellipse cx="105" cy="85" rx="16" ry="60" fill="#ffb5ad" />
          </g>
        </Pair>
      );
    case 'owl':
      return (
        <Pair>
          <path d="M66 140 Q39 113 40 56 Q41 47 53 56 Q87 74 142 80Z" fill={fur} />
          <path d="M62 112 56 74 108 99" fill={inner} />
        </Pair>
      );
    case 'dog':
      return (
        <Pair>
          <path d="M106 96Q57 54 28 130C-15 245 70 245 83 180Z" fill={inner} />
        </Pair>
      );
    case 'fox':
    case 'cat':
      return (
        <Pair>
          <path d="M49 161Q24 35 50 42Q111 57 128 100Z" fill={fur} />
          <path d="M64 132Q45 57 59 65L113 106Z" fill={species === 'cat' ? '#ffada7' : inner} />
        </Pair>
      );
  }
}

function Face({ species, paint, mood }: { species: Species; paint: Paint; mood: Mood }) {
  const { fur, inner, light, bib } = paint;
  const owl = species === 'owl';
  const cat = species === 'cat';
  const jaw = mood === 'talking' ? styles.mouthTalk : undefined;
  return (
    <g transform="rotate(-4 160 165)">
      <Ears species={species} paint={paint} />
      <path d="M42 169C50 94 98 72 160 72S270 94 278 169Q300 256 160 261Q20 256 42 169" fill={fur} />
      {species === 'fox' && (
        <Pair>
          <path d="M160 261Q34 259 28 171L47 182L42 160Q120 191 160 214" fill={bib} />
        </Pair>
      )}
      {species === 'dog' && <ellipse cx="205" cy="157" rx="36" ry="48" transform="rotate(18 205 157)" fill="#b96638" />}
      {cat ? (
        <>
          <Pair>
            <path d="M43 180l29 10-31 6m5 14l28-6-21 17M118 79q15 56 19-4" fill={inner} />
          </Pair>
          <path d="M147 73q13 80 26 0" fill={inner} />
        </>
      ) : (
        species !== 'bunny' && <path d="M125 85q9-22 32-27l-5 13q20-14 40-7l-14 13" fill={light} />
      )}
      {owl && (
        <Pair>
          <circle cx="110" cy="166" r="53" fill={bib} />
          <circle cx="110" cy="166" r="36" fill="#ffc859" />
        </Pair>
      )}
      <Pair>
        <ellipse cx="82" cy={owl ? 212 : 197} rx="20" ry="11" fill="#ff8988" opacity=".72" />
        {!owl && (
          <path
            d="M98 140q8-10 20-8"
            stroke={species === 'bunny' ? '#9b7972' : inner}
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <g className={styles.eyes}>
          <ellipse cx="111" cy="168" rx={owl ? 26 : 11} ry={owl ? 27 : 14} fill="#342336" />
          <circle cx="107" cy="162" r={owl ? 8 : 4} fill="white" />
          <circle cx="116" cy="175" r={owl ? 4 : 1.7} fill="#eed1bc" />
        </g>
      </Pair>
      {owl ? (
        <>
          <path className={jaw} d="M141 192Q160 235 179 192" fill="#d87916" />
          <path d="M139 191Q160 165 181 191L160 202Z" fill="#ffba25" />
        </>
      ) : (
        <>
          <ellipse cx="160" cy="211" rx="54" ry="40" fill={bib} />
          <g className={jaw}>
            <path d="M141 212Q160 219 179 212Q178 235 160 235T141 212" fill="#592b31" />
            <path d="M148 230Q160 219 172 230Q160 242 148 230" fill="#f18383" />
          </g>
          <path
            d="M138 210q7 12 22 0q15 12 22 0m-22 0v-11"
            stroke="#542f2e"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M140 188C140 176 180 176 180 188Q180 199 160 204Q140 199 140 188"
            fill={species === 'bunny' || cat ? '#dd716d' : '#422834'}
          />
          <ellipse cx="153" cy="186" rx="6" ry="3" fill="white" opacity=".47" />
          {cat && (
            <Pair>
              <path d="M29 193l43 10m-40 18 40-7" stroke="#58465a" strokeLinecap="round" strokeWidth="4" />
            </Pair>
          )}
        </>
      )}
    </g>
  );
}

function Body({ paint: { fur, bib, inner } }: { paint: Paint }) {
  return (
    <>
      <ellipse cx="160" cy="315" rx="95" ry="85" fill={fur} />
      <ellipse cx="160" cy="327" rx="64" ry="53" fill={bib} />
      <g transform="rotate(-6 160 271)">
        <path d="M106 260l-15 80 20-5 17 10 16-75" fill="#f3a322" />
        <path d="M97 316l32 5M99 304l32 5" stroke="#ffe88d" strokeWidth="6" />
        <path d="M78 233Q53 267 95 278Q177 299 237 266Q257 256 238 228" fill="#ffbd32" />
        <path d="M80 252Q156 282 239 246" fill="none" stroke="#ffdf68" strokeWidth="9" strokeLinecap="round" />
      </g>
      <Pair>
        <g transform="rotate(-22 85 364)">
          <ellipse cx="85" cy="364" rx="40" ry="48" fill={fur} />
          <ellipse cx="85" cy="370" rx="23" ry="24" fill={inner} opacity=".65" />
          <path d="M68 347v-2m16-4v-3m16 9v-2" stroke={inner} strokeWidth="8" opacity=".65" strokeLinecap="round" />
        </g>
      </Pair>
    </>
  );
}

function Receiver({ paint: { fur, bib, inner }, mood }: { paint: Paint; mood: Mood }) {
  return (
    <>
      <path d="M62 175Q26 242 109 283" fill="none" stroke="#ae3447" strokeWidth="28" strokeLinecap="round" />
      <path d="M55 175Q20 242 104 280" stroke="#fd6857" strokeWidth="21" fill="none" strokeLinecap="round" />
      <g transform="rotate(19 54 171)">
        <rect x="26" y="137" width="53" height="76" rx="23" fill="#d93f4b" />
        <rect x="25" y="139" width="41" height="67" rx="19" fill="#ff655a" />
        <path d="M35 165q-1-15 12-15" fill="none" stroke="#ffb097" strokeLinecap="round" strokeWidth="6" />
      </g>
      <g transform="rotate(-24 107 278)">
        <rect x="83" y="250" width="65" height="60" rx="21" fill="#c9344a" />
        <rect x="88" y="252" width="60" height="49" rx="19" fill="#ff655a" />
        <ellipse cx="121" cy="276" rx="17" ry="18" fill="#d93f4b" />
        <path d="M116 272h1m8-1h1m-6 10h1" stroke="#8a3440" strokeWidth="5" strokeLinecap="round" />
      </g>
      <path
        d="M39 333Q-4 265 19 221C28 198 65 197 79 221Q94 248 79 273C103 317 98 352 72 351Q51 351 39 333Z"
        fill={fur}
      />
      <path d="M32 218q5-6 11-7m1 19q5-6 11-7" stroke={bib} opacity=".68" strokeWidth="5" strokeLinecap="round" />
      <g className={mood === 'waving' ? styles.paw : undefined}>
        <ellipse cx="266" cy="303" rx="40" ry="65" transform="rotate(20 266 303)" fill={fur} />
        <ellipse cx="275" cy="281" rx="22" ry="19" fill={inner} opacity=".6" />
        <path d="M259 258h.1m16-6h.1m16 6h.1" stroke={inner} strokeLinecap="round" strokeWidth="12" opacity=".65" />
      </g>
    </>
  );
}

export function Character({
  species,
  mood = 'idle',
  size = '160px',
  hidden = false,
  className,
  portrait = false,
}: CharacterProps) {
  const id = useId();
  const paint = { ...coats[species], fur: 'url(#coat' + id + ')' };
  const crop = species === 'bunny' ? '4 -4 312 278' : '15 30 290 240';
  return (
    <svg
      viewBox={portrait ? crop : '-48 -6 416 426'}
      className={[styles.character, className].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      data-mood={mood}
      data-hidden={hidden || undefined}
      role="img"
      aria-label={hidden ? 'Кто-то звонит' : SPECIES_NAMES[species]}
    >
      <defs>
        <radialGradient id={'coat' + id} cx=".45" cy=".23" r=".78">
          <stop stopColor={paint.light} />
          <stop offset=".84" stopColor={paint.shade} />
        </radialGradient>
        {hidden && (
          <filter id={'shadow' + id}>
            <feFlood floodColor="#40385f" floodOpacity=".65" />
            <feComposite in2="SourceAlpha" operator="in" />
          </filter>
        )}
      </defs>
      {!portrait && <ellipse cx="160" cy="395" rx="133" ry="18" fill="#28455a" opacity=".14" />}
      <g className={styles.body} filter={hidden ? 'url(#shadow' + id + ')' : undefined}>
        {!portrait && <Body paint={paint} />}
        <Face species={species} mood={mood} paint={paint} />
        {!portrait && <Receiver paint={paint} mood={mood} />}
      </g>
    </svg>
  );
}
