/**
 * BABEL icons: one simple, thick shape per card / item (like the game's own
 * icons). Cards whose sign is already a bold letter or number keep it as
 * text. 24×24, drawn in currentColor.
 */
type Shape = React.ReactNode;

const st = (w = 3.4) => ({
  fill: "none",
  stroke: "currentColor",
  strokeWidth: w,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});
const fill = { fill: "currentColor" };

const HEART = (
  <path
    {...fill}
    d="M12 21S3 15.2 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 6.2-9 12-9 12z"
  />
);

/** Bold text signs (font of the game) */
const TEXT: Record<string, string> = {
  goldenVowels: "A",
  shorties: "4",
  longWords: "7+",
  extraLetter: "+A",
  againstClock: "−15",
  greed: "$",
  mirror: "Я",
  longTongue: "5+",
  bet: "?",
  chest: "?",
  echo: "×2",
  interest: "%",
  stolen: "−A",
  boss: "!",
  coins: "$",
};

const SHAPES: Record<string, Shape> = {
  // advantages
  hourglass: <path {...fill} d="M6 3h12l-6 9 6 9H6l6-9z" />,
  lowAim: (
    <>
      <circle {...st()} cx="12" cy="12" r="7.5" />
      <circle {...fill} cx="12" cy="12" r="3" />
    </>
  ),
  inheritance: <path {...st()} d="M3.5 12H15M11 7l5 5-5 5M20.5 5v14" />,
  streak: <path {...fill} d="M14 1.5 4.5 14h6.5L9.5 22.5 19.5 9.5H13z" />,
  hawkEye: (
    <>
      <path {...st(3)} d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
      <circle {...fill} cx="12" cy="12" r="3.4" />
    </>
  ),
  lantern: (
    <>
      <circle {...fill} cx="12" cy="12" r="5" />
      <path
        {...st(3)}
        d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M19.4 4.6l-1.8 1.8M6.4 17.6l-1.8 1.8"
      />
    </>
  ),
  detector: <path {...st(3.8)} d="M4.5 12.5 9.5 17.5 19.5 6.5" />,
  secondLife: HEART,
  pocket: <circle {...fill} cx="12" cy="12" r="8" />,
  magnet: <path {...st(3.8)} d="M6.5 3.5v8.5a5.5 5.5 0 0 0 11 0V3.5" />,
  shield: (
    <path {...fill} d="M12 2 4 5.2v6.3c0 5.2 3.4 8.6 8 10.5 4.6-1.9 8-5.3 8-10.5V5.2z" />
  ),
  hint: (
    <>
      <path {...fill} d="M12 2.5a7 7 0 0 0-4 12.7V18h8v-2.8A7 7 0 0 0 12 2.5z" />
      <path {...st(3)} d="M9 21.5h6" />
    </>
  ),
  calm: (
    <>
      <rect {...fill} x="6" y="4.5" width="4.2" height="15" rx="1.4" />
      <rect {...fill} x="13.8" y="4.5" width="4.2" height="15" rx="1.4" />
    </>
  ),
  scissors: (
    <>
      <circle {...st(3)} cx="6" cy="6.5" r="3" />
      <circle {...st(3)} cx="6" cy="17.5" r="3" />
      <path {...st(3.4)} d="M8.5 8.3 20 18M8.5 15.7 20 6" />
    </>
  ),
  // pacts
  blind: (
    <>
      <circle {...st(3)} cx="12" cy="12" r="8.5" />
      <path {...fill} d="M12 3.5a8.5 8.5 0 0 0 0 17z" />
    </>
  ),
  static: (
    <>
      <rect {...fill} x="4.5" y="10" width="15" height="11" rx="2.5" />
      <path {...st(3.2)} d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    </>
  ),
  silence: (
    <>
      <circle {...fill} cx="5" cy="12" r="2.6" />
      <circle {...fill} cx="12" cy="12" r="2.6" />
      <circle {...fill} cx="19" cy="12" r="2.6" />
    </>
  ),
  glass: <path {...st(3.2)} d="M12 2.5 20.5 12 12 21.5 3.5 12z" />,
  forger: <path {...st(4)} d="M6 6l12 12M18 6 6 18" />,
  hurry: <path {...st(3.6)} d="M4 5.5 10.5 12 4 18.5M12.5 5.5 19 12l-6.5 6.5" />,
  purist: (
    <>
      <circle {...st(3.2)} cx="12" cy="12" r="8" />
      <path {...st(3.2)} d="M5.5 18.5l13-13" />
    </>
  ),
  pricey: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M2.5 12.5V3.5h9L21.5 13.5l-9 9zM7.5 6.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"
    />
  ),
  fatigue: (
    <>
      <rect {...st(3)} x="2.5" y="7" width="17" height="10" rx="2.5" />
      <path {...st(3)} d="M21.5 10.5v3" />
      <rect {...fill} x="5.5" y="10" width="3.5" height="4" rx=".8" />
    </>
  ),
  // shop items
  extraLife: HEART,
  freeze: <path {...st(3.2)} d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6" />,
  exorcist: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M5 21V10.5a7 7 0 0 1 14 0V21l-2.3-2-2.3 2-2.4-2-2.3 2-2.4-2zM9.8 9.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm4.4 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"
    />
  ),
  blacksmith: (
    <>
      <path {...fill} d="M9.5 3.5l6-1.5 5 5-1.5 6-3-.8.8-3-3.4-3.4-3 .8z" />
      <path {...st(3.6)} d="M12.5 11.5 4 20" />
    </>
  ),
  sage: <path {...fill} d="M3 7.5l4.8 4.2L12 4.5l4.2 7.2L21 7.5 19 19.5H5z" />,
  magnifier: (
    <>
      <circle {...st(3.4)} cx="10" cy="10" r="6" />
      <path {...st(4)} d="m14.8 14.8 5.7 5.7" />
    </>
  ),
  ladder: <path {...st(3.2)} d="M7 2.5v19M17 2.5v19M7 7h10M7 12h10M7 17h10" />,
  amulet: <path {...fill} d="M12 1.5 14.6 9.4 22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" />,
  swap: <path {...st(3.2)} d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />,
  // event rewards
  time: (
    <>
      <circle {...st(3)} cx="12" cy="13" r="8" />
      <path {...st(3)} d="M12 9v4l2.5 2M9.5 2.5h5" />
    </>
  ),
  card: (
    <>
      <rect {...st(3)} x="5" y="3" width="14" height="18" rx="3" />
      <path {...st(3)} d="M10 9.5a2 2 0 1 1 3 1.7c-.7.4-1 .9-1 1.6M12 16.5v.2" />
    </>
  ),
  upgrade: <path {...st(3.4)} d="M12 20V5M6 11l6-6 6 6M6 20h12" />,
};

export default function BabelGlyph({
  id,
  className = "",
}: {
  id: string;
  className?: string;
}) {
  const text = TEXT[id];
  const shape = SHAPES[id];
  if (!text && !shape) return <span className={className}>?</span>;
  if (text) {
    // Text signs as text (the font of the game, sized by the tile)
    return (
      <span className={`babel-glyph babel-glyph--text ${className}`} data-len={text.length}>
        {text}
      </span>
    );
  }
  return (
    <svg
      className={`babel-glyph ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {shape}
    </svg>
  );
}
