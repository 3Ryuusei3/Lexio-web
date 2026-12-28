/** A thick check, centred in its own box (the "✓" of the system's font came
 *  out thin and off its middle) */
export default function CheckIcon({ label }: { label?: string }) {
  return (
    <svg viewBox="0 0 24 24" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d="M4.5 12.75 9.75 18 19.5 6.75" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
