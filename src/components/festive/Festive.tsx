/** Festive season decorations (see src/lib/festive.ts for when they show). All are decorative and hidden from screen readers. */

const BAUBLES = ["#c9742f", "#e8b07c", "#b3261e"];

/** A strand of greenery with baubles, stretched across the top edge of a band */
export function Garland({ className = "", hanging = false }: { className?: string; hanging?: boolean }) {
  const path = "M0 8 C150 50 300 50 450 14 C600 52 750 52 900 12 C1020 46 1110 46 1200 10";
  const balls: [number, number, number][] = [
    [120, 38, 7], [225, 45, 6], [330, 38, 7], [560, 40, 7], [675, 47, 6], [790, 38, 7], [990, 38, 7], [1080, 40, 6],
  ];
  return (
    <svg aria-hidden className={`pointer-events-none ${className}`} viewBox="0 0 1200 90" preserveAspectRatio="none" fill="none">
      <path d={path} stroke="#17704a" strokeWidth="6" strokeLinecap="round" />
      <path d={path} stroke="#0b5636" strokeWidth="2" strokeDasharray="2 10" />
      {balls.map(([x, y, r], i) =>
        hanging ? (
          <g key={x}>
            <line x1={x} y1={y - 12} x2={x} y2={y + 14} stroke="#e8b07c" strokeWidth="1.5" />
            <circle cx={x} cy={y + 22} r={r + 2} fill={BAUBLES[i % 3]} />
          </g>
        ) : (
          <circle key={x} cx={x} cy={y} r={r} fill={BAUBLES[i % 3]} />
        )
      )}
    </svg>
  );
}

/** Two holly leaves and berries, for the corner of a logo */
export function Holly({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden className={`pointer-events-none ${className}`} viewBox="0 0 32 32" fill="none">
      <path d="M16 18C12.5 10.5 6 8 1.5 11.5c1.6.4 2 1.6 1.4 2.8 1.5-.2 2.4.8 2.2 2.2 1.4-.4 2.5.4 2.6 1.8C10.6 17.4 13 18.4 16 18z" fill="#3f9d62" stroke="#0b5636" strokeWidth=".8" strokeLinejoin="round" />
      <path d="M16 18c3.5-7.5 10-10 14.5-6.5-1.6.4-2 1.6-1.4 2.8-1.5-.2-2.4.8-2.2 2.2-1.4-.4-2.5.4-2.6 1.8C21.4 17.4 19 18.4 16 18z" fill="#3f9d62" stroke="#0b5636" strokeWidth=".8" strokeLinejoin="round" />
      <circle cx="13.6" cy="19.4" r="2.9" fill="#c62828" />
      <circle cx="18.4" cy="19.4" r="2.9" fill="#c62828" />
      <circle cx="16" cy="16.2" r="2.9" fill="#d84236" />
      <circle cx="15.2" cy="15.3" r=".8" fill="#fff" fillOpacity=".7" />
    </svg>
  );
}

export function Snowflake({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden className={`pointer-events-none ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M12 2v20M4.9 7l14.2 10M4.9 17L19.1 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" />
    </svg>
  );
}
