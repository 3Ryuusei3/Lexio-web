/** A perfect level (INFINITO's map) or floor (BABEL's tower): the same star */
export default function PerfectStar({ className }: { className: string }) {
  return (
    <svg className={`perfect-star ${className}`} viewBox="-32 -32 64 64" aria-hidden="true">
      <path d="M0 -25L7.3 -9.6L24 -7.6L11.6 3.9L14.8 20.4L0 12.4L-14.8 20.4L-11.6 3.9L-24 -7.6L-7.3 -9.6Z" />
    </svg>
  );
}
