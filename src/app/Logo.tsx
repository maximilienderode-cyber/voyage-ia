// AIV logo mark: a map pin (travel, "near me") holding an AI sparkle, with a small star beside it.
// `inverse` = white badge with a terracotta pin, for use on the terracotta / photo header.

export default function LogoMark({ className = "", inverse = false }: { className?: string; inverse?: boolean }) {
  const badge = inverse ? "#ffffff" : "#a8461d";
  const ink = inverse ? "#a8461d" : "#ffffff";
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <rect width="64" height="64" rx="16" fill={badge} />
      {/* Map pin */}
      <path
        d="M31 11C21.6 11 14 18.4 14 27.6 14 40 31 53 31 53S48 40 48 27.6C48 18.4 40.4 11 31 11Z"
        fill={ink}
      />
      {/* AI sparkle inside the pin */}
      <path d="M31 18.5Q32.3 26.3 40 27.6 32.3 28.9 31 36.7 29.7 28.9 22 27.6 29.7 26.3 31 18.5Z" fill={badge} />
      {/* Small star */}
      <path d="M52 8Q52.7 12.3 57 13 52.7 13.7 52 18 51.3 13.7 47 13 51.3 12.3 52 8Z" fill={ink} />
    </svg>
  );
}
