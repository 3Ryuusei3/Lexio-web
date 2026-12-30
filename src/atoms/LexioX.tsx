const X =
  "M143.9 25Q145.1 22 156.4 22Q159.3 22 163.55 22.45Q167.8 22.9 167.8 23.3L150.8 57.9L168.4 91Q168.7 91.5 164.1 91.95Q159.5 92.4 156.3 92.4Q143.6 92.4 142.4 89L134.9 69.9L128.1 89.6Q127.1 92.4 115.3 92.4Q112.4 92.4 108.1 92Q103.8 91.6 104.2 90.9L119.8 56.3L103.6 23.3Q103.3 22.8 107.75 22.35Q112.2 21.9 115.3 21.9Q127.9 21.9 129.1 25.5L136 42.3Z";
const TILT = "rotate(-12 135.95 57.15) translate(135.95 57.15) scale(1.26) translate(-135.95 -57.15)";

/** The X of the game's logo (lexio-logo.svg), alone: yellow, its ink outline
 *  and its drop */
export default function LexioX({ className = "" }: { className?: string }) {
  return (
    <svg className={`lexio-x ${className}`} viewBox="77 -2 118 118" aria-hidden="true" focusable="false">
      <g stroke="#24004a" strokeWidth="13" strokeLinejoin="round" style={{ paintOrder: "stroke fill" }}>
        <path d={X} fill="#24004a" transform={`translate(0 6) ${TILT}`} />
        <path d={X} fill="#ffcc1f" transform={`translate(0 -3) ${TILT}`} />
      </g>
    </svg>
  );
}
