/** Ладошка — кнопка «помахать» во время разговора. */
export function HandIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <g fill="currentColor">
        <rect x="22" y="30" width="11" height="34" rx="5.5" transform="rotate(-12 27 47)" />
        <rect x="35" y="16" width="11" height="44" rx="5.5" />
        <rect x="48" y="12" width="11" height="48" rx="5.5" />
        <rect x="61" y="18" width="11" height="42" rx="5.5" />
        <rect x="70" y="44" width="11" height="28" rx="5.5" transform="rotate(38 75 58)" />
        <path d="M30 52 h44 v14 c0 14 -10 24 -23 24 c-12 0 -21 -9 -21 -21z" />
      </g>
    </svg>
  );
}
