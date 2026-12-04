// Decorative travel panorama for the header: mountains · countryside · city · sea.
// Pure SVG (no download, no image rights), white shapes at low opacity on the terracotta band.
// aria-hidden: it carries no information.

export default function Landscape({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 800 200"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Sun over the sea */}
      <circle cx="690" cy="62" r="26" fill="#ffd9a8" fillOpacity="0.55" />
      <circle cx="690" cy="62" r="40" fill="#ffd9a8" fillOpacity="0.15" />

      {/* Birds */}
      <g fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round">
        <path d="M560 52 q6 -6 12 0 q6 -6 12 0" />
        <path d="M596 40 q5 -5 10 0 q5 -5 10 0" />
      </g>

      {/* Mountains (far) */}
      <polygon points="0,200 0,118 58,62 104,104 168,34 236,112 282,86 344,200" fill="#fff" fillOpacity="0.16" />
      {/* Snow caps */}
      <polygon points="168,34 150,58 160,54 168,64 176,55 188,60" fill="#fff" fillOpacity="0.6" />
      <polygon points="58,62 46,76 54,73 60,80 66,74 72,78" fill="#fff" fillOpacity="0.5" />

      {/* Countryside hills + trees */}
      <path d="M210 200 Q 300 128 400 156 T 560 168 L 560 200 Z" fill="#fff" fillOpacity="0.22" />
      <g fill="#fff" fillOpacity="0.4">
        <rect x="318" y="146" width="3" height="12" />
        <circle cx="319.5" cy="141" r="8" />
        <rect x="342" y="150" width="3" height="10" />
        <circle cx="343.5" cy="146" r="6.5" />
        {/* Farmhouse */}
        <rect x="380" y="150" width="20" height="13" />
        <polygon points="377,151 390,141 403,151" />
      </g>

      {/* City skyline */}
      <g fill="#fff" fillOpacity="0.3">
        <rect x="452" y="128" width="22" height="72" />
        <rect x="478" y="108" width="18" height="92" />
        <rect x="484" y="94" width="6" height="14" />
        <rect x="500" y="136" width="26" height="64" />
        <rect x="530" y="118" width="16" height="82" />
        <polygon points="550,200 550,120 560,100 570,120 570,200" />
        <rect x="574" y="140" width="24" height="60" />
        <rect x="602" y="126" width="16" height="74" />
      </g>
      {/* Lit windows */}
      <g fill="#ffd9a8" fillOpacity="0.55">
        <rect x="457" y="136" width="4" height="5" />
        <rect x="465" y="150" width="4" height="5" />
        <rect x="483" y="120" width="4" height="5" />
        <rect x="506" y="146" width="4" height="5" />
        <rect x="535" y="132" width="4" height="5" />
        <rect x="580" y="150" width="4" height="5" />
      </g>

      {/* Sea */}
      <path d="M612 200 L612 168 Q 706 160 800 166 L800 200 Z" fill="#fff" fillOpacity="0.2" />
      <g fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round">
        <path d="M640 180 q10 -6 20 0 t20 0" />
        <path d="M716 188 q10 -6 20 0 t20 0" />
        <path d="M676 194 q8 -5 16 0 t16 0" />
      </g>
      {/* Sailboat */}
      <g fill="#fff" fillOpacity="0.55">
        <polygon points="742,166 742,132 762,164" />
        <polygon points="738,164 740,132 726,162" fillOpacity="0.35" />
        <path d="M722 168 L768 168 L760 176 L730 176 Z" />
      </g>

      {/* Foreground ground line */}
      <path d="M0 200 Q 200 186 400 192 T 800 190 L800 200 Z" fill="#fff" fillOpacity="0.12" />
    </svg>
  );
}
