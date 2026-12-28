/** SALVAVIDAS: a lifebuoy, cream with four pink bands and the ink outline */
export default function LifelineIcon() {
  return (
    <svg className="lifeline-icon" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="var(--clr-ink)" />
      <circle cx="50" cy="50" r="28.5" fill="none" stroke="var(--clr-cream)" strokeWidth="21" />
      {/* (each band, an eighth of the ring) */}
      <circle
        cx="50"
        cy="50"
        r="28.5"
        fill="none"
        stroke="var(--clr-lose)"
        strokeWidth="21"
        pathLength={80}
        strokeDasharray="10 10"
        strokeDashoffset="5"
      />
    </svg>
  );
}
