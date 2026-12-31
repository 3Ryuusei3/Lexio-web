import { RETIRED_CARDS } from "../modes/babel/cards";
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
  // (the ink outline draws the same line this much thicker: index.scss)
  style: { "--sw": `${w}px` } as React.CSSProperties,
});
const fill = { fill: "currentColor" };

const HEART = (
  <path {...fill} d="M12 21S3 15.2 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 6.2-9 12-9 12z" />
);

/** Bold text signs (font of the game) */
const TEXT: Record<string, string> = {
  // (LEXIO's steps: their chips and their row in a floor's points)
  lexio: "X",
  goldenVowels: "A",
  greed: "$",
  mirror: "Я",
  bet: "?",
  chest: "?",
  interest: "%",
  boss: "!",
  coins: "$",
};

// Each card its own drawing (none repeats another card's or a clan's)
// Perfeccionista: a medal on its ribbon
const MEDAL = (
  <>
    <path {...fill} d="M8.2 13.2 6 22l3.2-1.8 2.3 1.8.6-6.8zM15.8 13.2 18 22l-3.2-1.8-2.3 1.8-.6-6.8z" />
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 2a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm0 3.4a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2z"
    />
  </>
);
// Palabra de oro: a gold bar, shining
const INGOT = (
  <>
    <path {...fill} d="M2.5 20.5 6.2 10h11.6l3.7 10.5z" />
    <path {...st(2.8)} d="M16.5 2.5v4.5M14.25 4.75h4.5" />
  </>
);
// Sacrificio: a candle
const CANDLE = (
  <>
    <rect {...fill} x="8.5" y="11" width="7" height="11" rx="1.4" />
    <path {...fill} d="M12 1.8c2.6 3 3.2 4.7 3.2 5.9a3.2 3.2 0 0 1-6.4 0c0-1.2.6-2.9 3.2-5.9z" />
  </>
);
// The event's extra floor: a step up
const STAIRS = <path {...st(3.4)} d="M3 20.5h5v-5h5v-5h5v-5h3" />;

const SHAPES: Record<string, Shape> = {
  perfectionist: MEDAL,
  evGolden: INGOT,
  evSacrifice: CANDLE,
  sacrifice: CANDLE,
  golden: INGOT,
  bonus: STAIRS,
  bonusFloor: STAIRS,
  // Drawings for what were text signs
  // Cortitas: four little tiles
  shorties: (
    <>
      <rect {...fill} x="3.5" y="3.5" width="7.5" height="7.5" rx="1.8" />
      <rect {...fill} x="13" y="3.5" width="7.5" height="7.5" rx="1.8" />
      <rect {...fill} x="3.5" y="13" width="7.5" height="7.5" rx="1.8" />
      <rect {...fill} x="13" y="13" width="7.5" height="7.5" rx="1.8" />
    </>
  ),
  // Larguísimas: a long row of tiles
  longWords: (
    <>
      <rect {...st(2.8)} x="1.5" y="7.5" width="21" height="9" rx="2.2" />
      <path {...st(2.8)} d="M6.75 8v8M12 8v8M17.25 8v8" />
    </>
  ),
  // Letra extra: a tile and a plus
  extraLetter: (
    <>
      <rect {...fill} x="2.5" y="7" width="13" height="13" rx="3" />
      <path {...st(3)} d="M18.5 2.5v7M15 6h7" />
    </>
  ),
  // Contrarreloj: an alarm clock, its bells and feet (never a stopwatch, a
  // knob on top: that's SPRINT's symbol, modeSymbols.tsx)
  againstClock: (
    <>
      <circle {...st(2.8)} cx="12" cy="13.4" r="6.9" />
      <path {...st(2.6)} d="M12 10v3.6l2.4 1.4" />
      <path {...st(3.4)} d="M2.9 7.6 7 3.5M21.1 7.6 17 3.5" />
      <path {...st(2.8)} d="M6.6 19.4 4.8 21.6M17.4 19.4l1.8 2.2" />
    </>
  ),
  // Lengua larga: a tongue out
  longTongue: (
    <>
      <path {...st(2.8)} d="M2.5 8.5c4.5 2.7 14.5 2.7 19 0" />
      <path {...fill} d="M7.5 11h9v5.5a4.5 4.5 0 0 1-9 0z" />
    </>
  ),
  // Eco: a sound and its echoes
  echo: (
    <>
      <circle {...fill} cx="5.5" cy="12" r="2.8" />
      <path {...st(2.8)} d="M10.5 7.5a6.4 6.4 0 0 1 0 9M15 4a11 11 0 0 1 0 16" />
    </>
  ),
  // Robada: the gap a taken letter leaves (an empty, dashed tile)
  stolen: (
    <rect {...st(2.8)} x="3.5" y="3.5" width="17" height="17" rx="3.5" strokeDasharray="4.2 3.4" />
  ),
  // Combo: chain links
  combo: (
    <path
      {...st(2.8)}
      d="M10 14.5 8 16.5a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0M14 9.5l2-2a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0M9.5 14.5l5-5"
    />
  ),
  // Cosecha: an ear of wheat
  harvest: (
    <>
      <path {...st(2.8)} d="M12 22V9" />
      <ellipse {...fill} cx="12" cy="5" rx="2" ry="3.2" />
      <ellipse {...fill} cx="9" cy="10.5" rx="1.9" ry="3.1" transform="rotate(-38 9 10.5)" />
      <ellipse {...fill} cx="15" cy="10.5" rx="1.9" ry="3.1" transform="rotate(38 15 10.5)" />
      <ellipse {...fill} cx="9" cy="15.5" rx="1.9" ry="3.1" transform="rotate(-38 9 15.5)" />
      <ellipse {...fill} cx="15" cy="15.5" rx="1.9" ry="3.1" transform="rotate(38 15 15.5)" />
    </>
  ),
  // Premio gordo: a slot machine
  jackpot: (
    <>
      <rect {...st(2.8)} x="2" y="5.5" width="16" height="14" rx="2.6" />
      <rect {...fill} x="5" y="9.5" width="2.6" height="6" rx="0.8" />
      <rect {...fill} x="8.7" y="9.5" width="2.6" height="6" rx="0.8" />
      <rect {...fill} x="12.4" y="9.5" width="2.6" height="6" rx="0.8" />
      <path {...st(2.8)} d="M21.5 8v7.5" />
      <circle {...fill} cx="21.5" cy="5.5" r="1.9" />
    </>
  ),
  // Escalador: up and up
  climber: <path {...st(3.2)} d="M5 12.5 12 5.5l7 7M5 19.5l7-7 7 7" />,
  // Ficha ×2: two tiles
  tileX2: (
    <>
      <rect {...st(2.8)} x="8" y="2.5" width="13.5" height="13.5" rx="3" />
      <rect {...fill} x="2.5" y="8" width="13.5" height="13.5" rx="3" />
    </>
  ),
  // Hucha: a piggy bank
  piggyBank: (
    <>
      <ellipse {...fill} cx="11" cy="13" rx="8.2" ry="6.4" />
      <rect {...fill} x="17.5" y="10.6" width="4.5" height="4.6" rx="1.4" />
      <rect {...fill} x="5.5" y="17" width="3" height="4.5" rx="1" />
      <rect {...fill} x="12.5" y="17" width="3" height="4.5" rx="1" />
      <path {...fill} d="M7.5 8.2 9.6 3.6l2.8 4.4z" />
      <circle {...fill} cx="14.5" cy="4" r="1.8" />
    </>
  ),
  // Segundo aire: gusts of wind
  evGrace: (
    <path
      {...st(2.8)}
      d="M2.5 8.5h11a3 3 0 1 0-3-3M2.5 13h15.5a3 3 0 1 1-3 3M2.5 17.5h6"
    />
  ),
  // Empujón: two words already in (two rows ticked)
  evPush: (
    <>
      <path {...st(3)} d="M3 7.5 5.5 10 10 5M3 16.5 5.5 19 10 14" />
      <path {...st(3.4)} d="M13.5 7.5H21M13.5 16.5H21" />
    </>
  ),
  // Talón de Aquiles: a boot
  evBossWeak: (
    <path
      {...fill}
      d="M6.5 2.5h7v10.2l6.2 3c1.4.7 2.3 2 2.3 3.6V21H4.8c-1.2 0-1.8-.7-1.8-1.7V15l3.5-2.3z"
    />
  ),
  // Alquimia: a flask
  evAlchemy: (
    <path
      {...fill}
      d="M8.5 2.5h7v2.2h-1.3v4.8l5.7 9.3c1 1.6-.2 3.7-2.1 3.7H6.2c-1.9 0-3.1-2.1-2.1-3.7l5.7-9.3V4.7H8.5z"
    />
  ),
  // Piso en llamas: a thermometer up high
  evHotFloor: (
    <>
      <rect {...st(2.8)} x="9.5" y="2" width="5" height="13" rx="2.5" />
      <circle {...fill} cx="12" cy="17.5" r="4.6" />
      <path {...st(2.8)} d="M12 7v9" />
    </>
  ),
  // Rebajas: a percent sign
  evDiscount: (
    <>
      <path {...st(3)} d="M5 19 19 5" />
      <circle {...fill} cx="7" cy="7" r="2.7" />
      <circle {...fill} cx="17" cy="17" r="2.7" />
    </>
  ),
  // Viento a favor: a feather
  tailwind: (
    <>
      <path {...fill} d="M20.5 3C12.5 3 6.5 8.5 6.5 15.5v2h2c7 0 12-6 12-14.5z" />
      <path {...st(2.8)} d="M3 21l7.5-7.5" />
    </>
  ),
  // Trato del diablo: horns
  evDeal: (
    <>
      <circle {...fill} cx="12" cy="14" r="7.5" />
      <path {...fill} d="M5.5 10.5 3.5 2.5 9.5 7zM18.5 10.5l2-8L14.5 7z" />
    </>
  ),
  // Sin propina: no time reward (a crossed clock)
  noTip: (
    <>
      <circle {...st(2.8)} cx="12" cy="12" r="8.5" />
      <path {...st(2.8)} d="M12 7.5V12l2.5 1.8" />
      <path {...st(3)} d="M3.5 3.5l17 17" />
    </>
  ),
  // Vértigo: a dizzy face (crossed eyes, wavy mouth)
  // (a solid face with its features cut out: they read at small sizes)
  vertigo: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM8.40 10.94L7.52 11.83L6.17 10.48L7.06 9.60L6.17 8.72L7.52 7.37L8.40 8.26L9.28 7.37L10.63 8.72L9.74 9.60L10.63 10.48L9.28 11.83zM15.60 10.94L14.72 11.83L13.37 10.48L14.26 9.60L13.37 8.72L14.72 7.37L15.60 8.26L16.48 7.37L17.83 8.72L16.94 9.60L17.83 10.48L16.48 11.83zM7.2 14.9c1.6-1.3 3.2-1.3 4.8 0s3.2 1.3 4.8 0v2.3c-1.6 1.3-3.2 1.3-4.8 0s-3.2-1.3-4.8 0z"
    />
  ),
  // Apuesta: a die
  gamble: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4zm1 3.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm3.5 3.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm3.5 3.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"
    />
  ),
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
  detector: <path {...st(3.4)} d="M4.5 12.5 9.5 17.5 19.5 6.5" />,
  secondLife: HEART,
  // A pocket (its hem stitched) with a coin peeking out
  pocket: (
    <>
      <path
        {...fill}
        fillRule="evenodd"
        d="M15 1.6a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2zm0 2.6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
      />
      <path
        {...fill}
        fillRule="evenodd"
        d="M2.5 9h19v6c0 4.3-4.2 7.2-9.5 8.2C6.7 22.2 2.5 19.3 2.5 15zm3 3.2h13v-1.3h-13z"
      />
    </>
  ),  magnet: <path {...st(3.4)} d="M6.5 3.5v8.5a5.5 5.5 0 0 0 11 0V3.5" />,
  shield: <path {...fill} d="M12 2 4 5.2v6.3c0 5.2 3.4 8.6 8 10.5 4.6-1.9 8-5.3 8-10.5V5.2z" />,
  hint: (
    <>
      <path {...fill} d="M12 2.5a7 7 0 0 0-4 12.7V18h8v-2.8A7 7 0 0 0 12 2.5z" />
      <path {...st(3)} d="M9 21.5h6" />
    </>
  ),
  // Brújula: its ring and a needle
  compass: (
    <>
      <circle {...st(3)} cx="12" cy="12" r="9" />
      <path {...fill} d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6z" />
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
  forger: <path {...st(3.4)} d="M6 6l12 12M18 6 6 18" />,
  hurry: <path {...st(3.4)} d="M4 5.5 10.5 12 4 18.5M12.5 5.5 19 12l-6.5 6.5" />,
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
  // Exorcista (takes a pact away): an eraser
  // Exorcista: the pact torn in two
  exorcist: (
    <>
      <path {...fill} d="M3 4.5A2 2 0 0 1 5 2.5h5.5l-1.6 4 2.2 3-2.2 3.2 2.2 3.3-1.8 5.5H5a2 2 0 0 1-2-2z" />
      <path {...fill} d="M13.6 3.3H19a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6.4l1.9-5.2-2.2-3.3 2.2-3.2-2.2-3z" />
    </>
  ),
  blacksmith: (
    <>
      <path {...fill} d="M9.5 3.5l6-1.5 5 5-1.5 6-3-.8.8-3-3.4-3.4-3 .8z" />
      <path {...st(3.4)} d="M12.5 11.5 4 20" />
    </>
  ),
  // Sabio (picks the boss): an owl
  sage: (
    <>
      <path
        {...fill}
        fillRule="evenodd"
        d="M4.5 3 8.6 6.4h6.8L19.5 3v10.5a7.5 7.5 0 0 1-15 0zM9 8.6a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zm6 0a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z"
      />
      <circle {...fill} cx="9" cy="11.2" r="1.1" />
      <circle {...fill} cx="15" cy="11.2" r="1.1" />
      <path {...fill} d="M10.8 15.2h2.4L12 17.3z" />
    </>
  ),
  magnifier: (
    <>
      <circle {...st(3.4)} cx="10" cy="10" r="6" />
      <path {...st(3.4)} d="m14.8 14.8 5.7 5.7" />
    </>
  ),
  ladder: <path {...st(3.2)} d="M7 2.5v19M17 2.5v19M7 7h10M7 12h10M7 17h10" />,
  amulet: <path {...fill} d="M12 1.5 14.6 9.4 22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" />,
  swap: <path {...st(3.2)} d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />,
  // Bendición: the next card picked comes improved (a card, an arrow up)
  bless: (
    <>
      <rect {...fill} x="5" y="6" width="11" height="15" rx="2.5" />
      <path {...st(3)} d="M19 11V3M15.8 6 19 2.8 22.2 6" />
    </>
  ),
  // event rewards
  // (+S: a wall clock and a plus)
  time: (
    <>
      <circle {...st(2.8)} cx="9.8" cy="14.2" r="7.6" />
      <path {...st(2.8)} d="M9.8 10.4v4l2.7 1.7" />
      <path {...st(3)} d="M19.6 1.9v6.4M16.4 5.1h6.4" />
    </>
  ),
  card: (
    <>
      <rect {...st(3)} x="5" y="3" width="14" height="18" rx="3" />
      <path {...st(3)} d="M10 9.5a2 2 0 1 1 3 1.7c-.7.4-1 .9-1 1.6M12 16.5v.2" />
    </>
  ),
  upgrade: <path {...st(3.4)} d="M12 20V5M6 11l6-6 6 6M6 20h12" />,
  // new cards
  finale: (
    <>
      <path {...st(3.2)} d="M5.5 21.5V3" />
      <path {...fill} d="M7 3.5h12.5l-3 4.25 3 4.25H7z" />
    </>
  ),
  kickoff: (
    <path
      {...fill}
      d="M7 3.8v16.4a1 1 0 0 0 1.5.9l13-8.2a1 1 0 0 0 0-1.8l-13-8.2A1 1 0 0 0 7 3.8z"
    />
  ),
  scholar: (
    <>
      <path {...fill} d="M11 6.2C8.6 4.6 5.6 4 2.5 4.5v14c3.2-.4 6 .1 8.5 1.7z" />
      <path {...fill} d="M13 6.2c2.4-1.6 5.4-2.2 8.5-1.7v14c-3.2-.4-6 .1-8.5 1.7z" />
    </>
  ),
  // Reloj viejo (Reloj roto before): a pocket watch, its bow on top and its
  // chain ending in its bar (short: the family emblem sits bottom left)
  brokenClock: (
    <>
      <circle {...st(2.8)} cx="13" cy="14.5" r="7.2" />
      <circle {...st(2.2)} cx="13" cy="3.6" r="1.8" />
      <path {...fill} d="M11.6 5.4h2.8v2.3h-2.8z" />
      <path {...st(2.4)} d="M13 14.5V11M13 14.5l2.6-1.6" />
      <path {...st(1.8)} d="M13 8.6v.4M18.9 14.5h-.4M13 20.4V20M7.1 14.5h.4" />
      <path {...st(2)} strokeDasharray="0.1 2.6" d="M11.2 3.4C7.5 3.2 4.6 5 3.8 8.8" />
      <path {...st(2.4)} d="M2 10.2h3.6" />
    </>
  ),
  thiefPact: (
    <path
      {...fill}
      d="M2 9.5c3-1.7 6.5-1.7 10 0 3.5-1.7 7-1.7 10 0-.3 3.6-2.3 6-5 6-2 0-3.5-1.3-5-2.8-1.5 1.5-3 2.8-5 2.8-2.7 0-4.7-2.4-5-6zm5 1.4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"
      fillRule="evenodd"
    />
  ),
  // A spiral of half circles, wider each turn
  whirlPact: (
    <path
      {...st(2.8)}
      d="M12 10.6A1.75 1.75 0 0 1 15.5 10.6A3.5 3.5 0 0 1 8.5 10.6A5.25 5.25 0 0 1 19 10.6A7 7 0 0 1 5 10.6"
    />
  ),
  mortgage: <path {...fill} d="M12 2.5 22 11h-3v10H5V11H2zM10 15v6h4v-6z" fillRule="evenodd" />,
  // A broken heart: two halves and the crack between them
  // Corazón roto: a whole heart cracked down the middle (a zigzag of
  // straight lines), its halves just apart
  noLives: (
    <>
      <path
        {...fill}
        transform="translate(-0.6 0) rotate(-5 12 21)"
        d="M12 21C7.5 17.8 3 14.5 3 9a4.6 4.6 0 0 1 9-1.6l-1.8 3.4 2.8 2.8-2.4 3.2z"
      />
      <path
        {...fill}
        transform="translate(0.6 0) rotate(5 12 21)"
        d="M12 21c4.5-3.2 9-6.5 9-12a4.6 4.6 0 0 0-9-1.6l-1.8 3.4 2.8 2.8-2.4 3.2z"
      />
    </>
  ),
  wildcard: (
    <>
      <rect
        {...st(2.8)}
        x="3"
        y="5"
        width="10"
        height="15"
        rx="2.5"
        transform="rotate(-10 8 12.5)"
      />
      <rect {...fill} x="11" y="4" width="10" height="15" rx="2.5" transform="rotate(10 16 11.5)" />
    </>
  ),
  umbrella: (
    <>
      <path {...fill} d="M12 3a9.5 9.5 0 0 1 9.5 9.5h-19A9.5 9.5 0 0 1 12 3z" />
      <path {...st(3)} d="M12 12.5v6a2.5 2.5 0 0 1-5 0" />
    </>
  ),
};

// Elite floors' bonuses: the drawing of what they add to (the same shape,
// so they aren't extra emblems)
SHAPES.bonusTime = SHAPES.time;
// 2×1 (the gift letter in twice the words): "2×1" in a frame, like a
// deal's sticker; not a profile icon
SHAPES.twoForOne = (
  <>
    <rect fill="none" stroke="currentColor" strokeWidth="2.2" x="1.1" y="4.6" width="21.8" height="14.8" rx="3.2" />
    <text
      x="12"
      y="16.3"
      fill="currentColor"
      fontSize="10.5"
      textAnchor="middle"
      style={{ fontFamily: "var(--font-display)" }}
    >
      2×1
    </text>
  </>
);
SHAPES.bonusGoal = SHAPES.lowAim;
SHAPES.bonusCoins = SHAPES.piggyBank;
SHAPES.bonusTiles = SHAPES.tileX2;
SHAPES.bonusCarry = SHAPES.inheritance;
SHAPES.bonusClimb = SHAPES.climber;
// The event's floors, in a floor's points
SHAPES.hotFloor = SHAPES.evHotFloor;
SHAPES.bonusFloor = SHAPES.evGolden;


// A passed elite floor's points (×1,5): its star (not a clan emblem: the
// clans have their own star)
SHAPES.eliteFloor = (
  <path {...fill} d="M12 2.5l2.6 6.2 6.7.6-5.1 4.4 1.6 6.6L12 16.8l-5.8 3.5 1.6-6.6-5.1-4.4 6.7-.6z" />
);

// Relics (an elite floor won): a crown; the others borrow the item's sign
SHAPES.relicCrown = (
  <path {...fill} d="M3 8.5l4.6 3.6L12 4.5l4.4 7.6L21 8.5l-1.8 10H4.8zM5 20.2h14V22H5z" />
);
SHAPES.relicForge = SHAPES.blacksmith;
SHAPES.relicHeart = HEART;
SHAPES.relicAmulet = SHAPES.amulet;
SHAPES.relicBless = SHAPES.bless;
TEXT.relicGold = "$";

// ── Fourth batch ──
// Estreno: the first one
TEXT.opening = "1";
// Medida justa: one more or one less
TEXT.rightSize = "±";
// Rima: two lines that end the same (the same tile at their end)
// Dominó (the Rima card since December 2026): a tile, its halves joined
// to the next one's (the rhyme drawing is kept for later as rhymeOld)
SHAPES.rhyme = (
  <path
    {...fill}
    fillRule="evenodd"
    transform="rotate(35 12 12)"
    d="M9.5 1.5h5A2.5 2.5 0 0 1 17 4v16a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 20V4a2.5 2.5 0 0 1 2.5-2.5zM8.6 11.3h6.8v1.4H8.6zM12 5a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 12 5zM10 15.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zM14 15.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z"
  />
);
SHAPES.rhymeOld = (
  <>
    <path {...st(3)} d="M2.5 7h9M6.5 17h5" />
    <rect {...fill} x="14" y="3" width="7.5" height="8" rx="2" />
    <rect {...fill} x="14" y="13" width="7.5" height="8" rx="2" />
  </>
);
// Crescendo: bars growing one after another
SHAPES.crescendo = (
  <>
    <rect {...fill} x="2" y="15" width="4" height="6.5" rx="1" />
    <rect {...fill} x="7.5" y="11" width="4" height="10.5" rx="1" />
    <rect {...fill} x="13" y="7" width="4" height="14.5" rx="1" />
    <path {...st(2.8)} d="M18.5 7.5 21 3l1.5 4.5" />
    <path {...st(2.8)} d="M21 3.5v18" />
  </>
);
// Cazador: a bow, the arrow ready
SHAPES.hunter = (
  <>
    <path {...st(3)} d="M6 2.5c6.5 2.6 6.5 16.4 0 19M6 2.5v19" />
    <path {...st(2.8)} d="M3 12h14" />
    <path {...fill} d="M22.5 12 16 7.8v8.4z" />
  </>
);
// Anagramista: the same tiles, shuffled
SHAPES.anagram = (
  <>
    <rect {...fill} x="1.5" y="9" width="6" height="6.5" rx="1.6" />
    <rect {...fill} x="9" y="3.5" width="6" height="6.5" rx="1.6" />
    <rect {...fill} x="16.5" y="12" width="6" height="6.5" rx="1.6" />
    <path {...st(2.8)} d="M7 20.5c3 1.5 7 1.5 10-.5" />
  </>
);
// Diana: rings
SHAPES.target = (
  <>
    <circle {...st(2.8)} cx="12" cy="12" r="9" />
    <circle {...st(2.8)} cx="12" cy="12" r="4.8" />
    <circle {...fill} cx="12" cy="12" r="1.8" />
  </>
);
// Marea: waves
SHAPES.tide = <path {...st(3)} d="M2.5 9c2.4-2.4 4.8-2.4 7.2 0s4.8 2.4 7.2 0 3.6-1.6 4.6-.6M2.5 16c2.4-2.4 4.8-2.4 7.2 0s4.8 2.4 7.2 0 3.6-1.6 4.6-.6" />;
// Máscara
SHAPES.mask = (
  <path
    {...fill}
    fillRule="evenodd"
    d="M2 7c3-1.5 6.5-1.5 10 1 3.5-2.5 7-2.5 10-1 0 6-2.5 10-6 10-2 0-3-1.5-4-3-1 1.5-2 3-4 3-3.5 0-6-4-6-10zm4.5 3.2a2.2 1.6 0 1 0 4.4 0 2.2 1.6 0 0 0-4.4 0zm6.6 0a2.2 1.6 0 1 0 4.4 0 2.2 1.6 0 0 0-4.4 0z"
  />
);
// Tormenta: a cloud and its bolt
SHAPES.storm = (
  <>
    <path {...fill} d="M6.5 14a4.5 4.5 0 0 1 .6-9 5.5 5.5 0 0 1 10.4 1.6A3.7 3.7 0 0 1 18 14z" />
    <path {...fill} d="M12.5 15 9 20h3l-1.5 3.5L15 18h-3l1.5-3z" />
  </>
);
// Orgullo: no climbing (the way up, closed)
SHAPES.pride = (
  <>
    <path {...st(3.4)} d="M4.5 3h15" />
    <path {...st(3.4)} d="M5 14.5l7-7 7 7M12 8v13" />
  </>
);
// Mano fría: an open hand, a snowflake by it
SHAPES.cold = (
  <>
    <rect {...fill} x="5.6" y="7.5" width="2.7" height="7" rx="1.35" />
    <rect {...fill} x="9" y="5" width="2.7" height="8" rx="1.35" />
    <rect {...fill} x="12.4" y="6" width="2.7" height="7" rx="1.35" />
    <rect {...fill} x="15.8" y="9" width="2.7" height="5" rx="1.35" />
    <path {...fill} d="M5.6 12.5h12.9v3.2c0 3.5-2.8 6.3-6.3 6.3h-.4c-3.4 0-6.2-2.8-6.2-6.2z" />
    <path {...fill} d="M5.6 16.2 2.6 13a1.6 1.6 0 0 1 2.3-2.2l2.6 2.6z" />
    <path {...st(2)} d="M20 .8v7M17 2.55l6 3.5M17 6.05l6-3.5" />
  </>
);
// Tiempo prestado: a clock going back
SHAPES.loan = (
  <>
    <path {...st(3)} d="M4.5 9A8.5 8.5 0 1 1 3.5 13" />
    <path {...fill} d="M2 4.5 7.5 9.5 1.5 11z" />
    <path {...st(2.8)} d="M12 7.5V12l3 2" />
  </>
);
// Destino: a fork in the path
SHAPES.fate = <path {...st(3.2)} d="M12 22v-8M12 14 5 5M12 14l7-9M3 8V3.5h4.5M21 8V3.5h-4.5" />;
// Jugada maestra: a magic wand, its star held on the stick, sparkles
// well apart
SHAPES.masterPlay = (
  <>
    <path {...st(3.4)} d="M3.5 20.5 13 11" />
    <path {...fill} d="M14.56 3.27 16.44 6.55 20.21 6.15 17.67 8.96 19.22 12.42 15.76 10.87 12.95 13.41 13.35 9.64 10.07 7.76 13.77 6.97z" />
    <path {...fill} d="M4 1.46l0.68 1.36 1.36 0.68-1.36 0.68-0.68 1.36-0.68-1.36-1.36-0.68 1.36-0.68zM20.5 17.46l0.68 1.36 1.36 0.68-1.36 0.68-0.68 1.36-0.68-1.36-1.36-0.68 1.36-0.68z" />
  </>
);
// Forjador de palabras: an anvil, two sparks flying off it
SHAPES.wordForge = (
  <>
    <path
      {...fill}
      d="M2 9.5h15.5l1-1.5H22v3.6c-2 .2-3.5 1.4-4 3.4h-2.5v2.5l2.5 1.2V22H6v-3.3l2.5-1.2V15H8C5 15 2.8 12.8 2 9.5z"
    />
    <path {...fill} d="M8 1.5l.8 1.9 1.9.8-1.9.8L8 6.9l-.8-1.9-1.9-.8 1.9-.8zM15.5 3l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
  </>
);
// Estandarte (Emblema's id): a pennant on its pole with a star (the banner
// of your family)
SHAPES.emblem = (
  <>
    <path {...st(3)} d="M4 2v20" />
    <path
      {...fill}
      fillRule="evenodd"
      d="M5.5 2.5H22l-4.3 6.5L22 15.5H5.5zM12.20 5.30L13.11 7.75L15.72 7.86L13.67 9.48L14.37 11.99L12.20 10.55L10.03 11.99L10.73 9.48L8.68 7.86L11.29 7.75z"
    />
  </>
);
// Tesoro enterrado: the X that marks the spot over a mound, a coin peeking out
SHAPES.relicBuried = (
  <>
    <path {...st(3.2)} d="M8 2.5l7 7M15 2.5l-7 7" />
    <path {...fill} fillRule="evenodd" d="M1.5 21.5c1.2-5 5.4-8 10.5-8s9.3 3 10.5 8zM15.5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm0 1.4a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z" />
  </>
);
// Primer vistazo: an eye with its two marks (the first and last letter)
SHAPES.firstLook = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 7c4 0 6.8 2.6 8.2 5-1.4 2.4-4.2 5-8.2 5s-6.8-2.6-8.2-5C5.2 9.6 8 7 12 7zm0 2.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z"
    />
    <path {...st(2.8)} d="M2 3.5v3.5M22 3.5v3.5M2 17v3.5M22 17v3.5" />
  </>
);
// Regalo inesperado: a wrapped present, its ribbon and bow
SHAPES.surprise = (
  <>
    <path {...fill} fillRule="evenodd" d="M2.5 8h19v4.2h-19zM4 13.2h16v7.3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM10.8 8v13.5h2.4V8z" />
    <path {...fill} d="M12 7.5C10.2 3.8 6 3 6 5.5s3.6 2 6 2zm0 0c1.8-3.7 6-4.5 6-2s-3.6 2-6 2z" />
  </>
);
// Venda: a blindfolded face (alone, the band read as a bandana)
SHAPES.blindfold = (
  <>
    <circle {...st(2.8)} cx="11" cy="12.5" r="8.5" />
    <path {...fill} d="M1.5 8.5h19v5h-19z" />
    <path {...fill} d="M20 9.5 23.5 6l-.5 5zM20 12.5l3.5 1.5-1.5 4z" />
    <path {...st(2.4)} d="M8.5 17.2h5" />
  </>
);
// Bien envuelto (Peaje's id): a present inside another, layer on layer
SHAPES.toll = (
  <>
    <rect {...st(2.4)} x="2" y="5.5" width="20" height="17" rx="3" />
    <path {...fill} fillRule="evenodd" d="M6 10h12v3H6zM7 13.8h10V19H7zM10.9 10v9h2.2v-9z" />
    <path {...fill} d="M12 9.6c-1.3-2.6-4.3-3.2-4.3-1.4S10.3 9.6 12 9.6zm0 0c1.3-2.6 4.3-3.2 4.3-1.4S13.7 9.6 12 9.6z" />
    <path {...st(2.4)} d="M12 5.5V1.8M9.5 2.6 12 4.4l2.5-1.8" />
  </>
);
// Cartógrafo: a folded map
SHAPES.mapMaker = <path {...st(2.8)} d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" />;
// Cáliz: a cup
SHAPES.relicChalice = (
  <>
    <path {...fill} d="M5 2.5h14c0 6-2.5 9.5-7 9.5S5 8.5 5 2.5z" />
    <path {...st(3)} d="M12 12v6M7 21h10" />
  </>
);
// Llave maestra
SHAPES.relicKey = (
  <>
    <circle {...st(3)} cx="7.5" cy="12" r="4.5" />
    <path {...st(3)} d="M12 12h9.5M18.5 12v4M15.5 12v3" />
  </>
);
// Tótem: stacked faces, wings on the middle one
SHAPES.relicTotem = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M9.5 1.5h5a2 2 0 0 1 2 2v18.5h-9V3.5a2 2 0 0 1 2-2zM9.8 5v2.6h1.6V5zm2.8 0v2.6h1.6V5zM10 16.5v1.8h4v-1.8z"
    />
    <path {...fill} d="M7 9.5 1.5 8l1.8 5.5L7 14.5zM17 9.5 22.5 8l-1.8 5.5-3.7 1z" />
  </>
);
// Corona de espinas: a ring of thorns
SHAPES.relicThorns = (
  <path
    {...st(2.8)}
    d="M12 2.5l2 3.7 4-1.4-.4 4.2 3.9 1.6-3 3 1.9 3.7-4.2.3-1.2 4L12 19.2 9 21.6l-1.2-4-4.2-.3 1.9-3.7-3-3 3.9-1.6-.4-4.2 4 1.4z"
  />
);
// Reloj de bronce: a mantel clock (its dome, its feet)
SHAPES.relicClock = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M3.5 19.5V12a8.5 8.5 0 0 1 17 0v7.5zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"
    />
    <path {...st(2.8)} d="M12 9.5V12l1.8 1.4M2.5 22h19" />
  </>
);
// Oráculo: a crystal ball on its stand
SHAPES.relicOracle = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM8.8 5.6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
    />
    <path {...fill} d="M6 19.5h12l1.5 3h-15z" />
  </>
);

// ── Fifth batch (families) ──
// Lingote: gold bars stacked (two below, one on top)
SHAPES.ingot = (
  <>
    <path {...fill} d="M1.5 21.5 3 16.2h7.6l1.4 5.3zM12 21.5l1.4-5.3H21l1.5 5.3zM6.8 14.6l1.4-5.3h7.6l1.4 5.3z" />
    <path {...st(2.4)} d="M12 2.5v3.6M10.2 4.3h3.6" />
  </>
);
// Tesorero: a coin and a plus
SHAPES.treasurer = (
  <>
    <circle {...st(2.8)} cx="9.5" cy="14.5" r="7" />
    <circle {...fill} cx="9.5" cy="14.5" r="3.4" />
    <path {...st(3)} d="M18.5 2.5v6.5M15.25 5.75h6.5" />
  </>
);
// Mecenas: a coin paying for a letter tile
SHAPES.patron = (
  // Soborno (Mecenas before): an envelope slid across, a coin peeking out
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M3.5 8.5h17a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19.5V10a1.5 1.5 0 0 1 1.5-1.5zM4.6 10.2 12 15.2l7.4-5v2.2L12 17.4l-7.4-5z"
    />
    <path {...fill} fillRule="evenodd" d="M16.5 1.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2zM15.7 3.3v3.4h1.6V3.3z" />
  </>
);
// Caja fuerte: a safe, its dial and handle, on its feet
SHAPES.vault = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M5 2.5h14A2.5 2.5 0 0 1 21.5 5v12a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V5A2.5 2.5 0 0 1 5 2.5zM10.5 6.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6zM16.8 7.5v7h2v-7z"
    />
    <circle {...fill} cx="10.5" cy="11" r="1.9" />
    <rect {...fill} x="4.5" y="18.5" width="3.5" height="3.5" rx="0.9" />
    <rect {...fill} x="16" y="18.5" width="3.5" height="3.5" rx="0.9" />
  </>
);
// Usura: a coin under lock
SHAPES.usury = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M8 2.9a5.6 5.6 0 1 1 0 11.2A5.6 5.6 0 0 1 8 2.9zm0 3.6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
    />
    <rect {...fill} x="13" y="14.5" width="9" height="7.5" rx="1.8" />
    <path {...st(2.6)} d="M15.3 14.5v-1.8a2.2 2.2 0 0 1 4.4 0v1.8" />
  </>
);
// Tesoro del dragón: a heap of coins, glinting
SHAPES.hoard = (
  <>
    <circle {...fill} cx="5.4" cy="18.6" r="3.1" />
    <circle {...fill} cx="12" cy="18.6" r="3.1" />
    <circle {...fill} cx="18.6" cy="18.6" r="3.1" />
    <circle {...fill} cx="8.7" cy="12.9" r="3.1" />
    <circle {...fill} cx="15.3" cy="12.9" r="3.1" />
    <circle {...fill} cx="12" cy="7.2" r="3.1" />
    <path {...fill} d="M4.5 2l.75 1.75L7 4.5l-1.75.75L4.5 7l-.75-1.75L2 4.5l1.75-.75zM19.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
  </>
);
// Rayo: a zigzag striking the ground
SHAPES.bolt = (
  <>
    <path {...st(3)} d="M15 2 8.5 10.5h7L10.2 17.5" />
    <path {...fill} d="M7.2 21.2l.9-6.4 5.2 3.9z" />
    <path {...st(2.6)} d="M2.5 22h3M15 22h6.5" />
  </>
);
// A toda prisa: a clock rushing (speed lines behind it)
SHAPES.rush = (
  <>
    <circle {...st(2.8)} cx="14.5" cy="12" r="7.5" />
    <path {...st(2.8)} d="M14.5 8v4l2.6 1.8" />
    <path {...st(2.8)} d="M1.8 8h3M1.5 12h2.6M1.8 16h3" />
  </>
);
// Atajo: the long way round (dashed) and the arrow cutting across
SHAPES.shortcut = (
  <>
    <path {...st(2.2)} d="M3.5 20.5h17v-17" strokeDasharray="2.4 3" />
    <path {...st(3.2)} d="M4 17.5Q8 8.5 17 5.5" />
    <path {...fill} d="M20.5 4.2 13.6 2.6l2.6 7.2z" />
  </>
);
// Cometa: its head and the tail behind it
SHAPES.comet = (
  <>
    <circle {...fill} cx="16.5" cy="7.5" r="4.8" />
    <path {...st(3)} d="M12.6 11.4 3.5 20.5M11.2 6.4 5.5 12.1M17.6 12.4l-5.4 5.4" />
  </>
);
// Domador: the lion tamer's whip (the chair didn't read)
SHAPES.tamer = (
  // (handle at the bottom right: the family emblem sits bottom left)
  <g transform="matrix(-1 0 0 1 24 0)">
    <path {...st(4)} d="M3.5 21 8 16.5" />
    <path {...st(2.4)} d="M8 16.5C12 12.5 20.5 13.5 20 7.5 19.6 3 13.5 3 13.8 7c.2 2.2 2.8 2.6 4 1.2" />
    <path {...st(2)} d="M20.5 2.2v1.6M22.6 4.4h-1.6M2.8 9.5l1.4.8M5.5 6.5l.6 1.5" />
  </g>
);
// Coleccionista: a jar, coins inside
SHAPES.collector = (
  <>
    <rect {...fill} x="6.5" y="1.8" width="11" height="3.4" rx="1.1" />
    <path
      {...st(2.6)}
      d="M8.5 6.5v1.2C6.2 8.8 5 10.4 5 12.6v6.4a2.5 2.5 0 0 0 2.5 2.5h9a2.5 2.5 0 0 0 2.5-2.5v-6.4c0-2.2-1.2-3.8-3.5-4.9V6.5"
    />
    <circle {...fill} cx="9.6" cy="17.4" r="1.9" />
    <circle {...fill} cx="14.4" cy="17.4" r="1.9" />
    <circle {...fill} cx="12" cy="13.4" r="1.9" />
  </>
);
// Adrenalina: a heartbeat line
SHAPES.adrenaline = <path {...st(3)} d="M1.5 13h4.3l2-4.5 3.2 11 3.4-16 2.6 9.5h5.5" />;
// Temerario: a skull
SHAPES.daredevil = (
  <path
    {...fill}
    fillRule="evenodd"
    d="M12 2a8.2 8.2 0 0 0-8.2 8.2c0 2.7 1.3 4.8 3.2 6v3.8A1.6 1.6 0 0 0 8.6 21.6h6.8a1.6 1.6 0 0 0 1.6-1.6v-3.8c1.9-1.2 3.2-3.3 3.2-6A8.2 8.2 0 0 0 12 2zM8.7 8.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zm6.6 0a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM12 13.8l-1.3 2.4h2.6zM10.2 18.4v3.2h1.1v-3.2zm2.5 0v3.2h1.1v-3.2z"
  />
);
// La arena: a colosseum, two rows of arches
SHAPES.arena = (
  <>
    <rect {...fill} x="1.5" y="3.5" width="21" height="3" rx="1" />
    <path
      {...fill}
      fillRule="evenodd"
      d="M2.5 7.5h19v14h-19zM4.55 13.8v-2.5a1.8 1.8 0 0 1 3.6 0v2.5zm5.65 0v-2.5a1.8 1.8 0 0 1 3.6 0v2.5zm5.65 0v-2.5a1.8 1.8 0 0 1 3.6 0v2.5zM4.55 21.5v-2.7a1.8 1.8 0 0 1 3.6 0v2.7zm5.65 0v-2.7a1.8 1.8 0 0 1 3.6 0v2.7zm5.65 0v-2.7a1.8 1.8 0 0 1 3.6 0v2.7z"
    />
  </>
);
// Corazón de piedra: a heart cut like a stone, its facets showing
SHAPES.stoneheart = (
  <path
    {...st(2.6)}
    d="M12 21 3 11.5V7l3.5-3.5H9l3 3 3-3h2.5L21 7v4.5zM3.2 7.2 9 9.5l3-3 3 3 5.8-2.3M9 9.5 12 21l3-11.5"
  />
);
// Transfusión: a blood bag with its cross, the tube below
SHAPES.transfusion = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M6 2.5h12A1.5 1.5 0 0 1 19.5 4v8.5a6 6 0 0 1-6 6h-3a6 6 0 0 1-6-6V4A1.5 1.5 0 0 1 6 2.5zM10.9 6.5v2.6H8.3v2.2h2.6v2.6h2.2v-2.6h2.6V9.1h-2.6V6.5z"
    />
    <path {...st(2.6)} d="M12 18.5v4" />
  </>
);
// Fénix: a bird rising, wings up, a flame for a tail
SHAPES.phoenix = (
  <>
    <path {...fill} d="M12 13.5C9.5 9.2 6.2 5.2 1.8 3.8c.6 4.6 3 8.6 7.4 10.6zM12 13.5c2.5-4.3 5.8-8.3 10.2-9.7-.6 4.6-3 8.6-7.4 10.6z" />
    <circle {...fill} cx="12" cy="8.6" r="2.4" />
    <path {...fill} d="M12 11.5c2.4 3.2 3 6 0 11-3-5-2.4-7.8 0-11z" />
  </>
);
// Sangría: a knife and a drop of blood
SHAPES.bloodletting = (
  <>
    <path {...fill} d="M15.6 5.6 18.4 8.4 7.6 18.2 2.6 19.4 3.8 14.4z" />
    <path {...st(2.8)} d="M14 4l6 6" />
    <path {...st(3.2)} d="M19.2 4.8l2.3-2.3" />
    <path {...fill} d="M16.5 13.2s3.2 3.5 3.2 5.6a3.2 3.2 0 0 1-6.4 0c0-2.1 3.2-5.6 3.2-5.6z" />
  </>
);
// Corazón de león: a heart wearing a crown
SHAPES.lionheart = (
  <>
    <path
      {...fill}
      transform="translate(3.6 7) scale(0.7)"
      d="M12 21S3 15.2 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 6.2-9 12-9 12z"
    />
    <path {...fill} d="M5.8 9.4 5 2.8l3.6 2.6L12 1.3l3.4 4.1L19 2.8l-.8 6.6z" />
  </>
);
// Equilibrista: a figure on the rope, its pole across
SHAPES.tightrope = (
  <>
    <circle {...fill} cx="12" cy="4" r="2.3" />
    <path {...st(3)} d="M12 7.5v6M12 13.5l-2 4.8M12 13.5l2 4.8" />
    <path {...st(2.6)} d="M2.5 11.5Q12 7.5 21.5 11.5M1.5 18.5c7 2.4 14 2.4 21 0" />
  </>
);
// Justo: the pointer right on the mark
SHAPES.exact = (
  <>
    <path {...fill} d="M7 2.5h10L12 9.5z" />
    <path {...st(3)} d="M2.5 14h19M12 11.5v8.5M5 14v3.5M19 14v3.5" />
  </>
);
// Techo: a slab on top, bars growing up to it and stopping
SHAPES.ceiling = (
  <>
    <rect {...fill} x="1.5" y="2.5" width="21" height="3.8" rx="1.2" />
    <rect {...fill} x="2.5" y="15" width="5" height="6.5" rx="1.2" />
    <rect {...fill} x="9.5" y="11" width="5" height="10.5" rx="1.2" />
    <rect {...fill} x="16.5" y="8.5" width="5" height="13" rx="1.2" />
  </>
);
// Austero: an empty bowl (frugal: only the first words count)
SHAPES.austere = (
  <>
    {/* an empty bowl on its foot, one grain left in it */}
    <path {...fill} d="M2 10.5h20a10 10 0 0 1-20 0z" />
    <path {...fill} d="M8 20h8l1 2.5H7z" />
    <path {...st(2.6)} d="M12 2.5v3" />
  </>
);
// Medida de oro: a balance scale
SHAPES.goldMeasure = (
  <>
    <path {...st(3)} d="M12 3v17M7 21h10M4 6.5h16" />
    <path {...st(1.8)} d="M4 6.5 1.6 13M4 6.5 6.4 13M20 6.5 17.6 13M20 6.5 22.4 13" />
    <path {...fill} d="M1 13h6a3 3 0 0 1-6 0zM17 13h6a3 3 0 0 1-6 0z" />
  </>
);
// Cadena de oro: a straight chain (two rings and one seen edge-on)
SHAPES.chainGold = (
  <>
    <rect {...st(2.6)} x="1.5" y="7.5" width="9.5" height="9" rx="4.5" />
    <rect {...st(2.6)} x="13" y="7.5" width="9.5" height="9" rx="4.5" />
    <rect {...fill} x="7.5" y="10.5" width="9" height="3" rx="1.5" />
  </>
);
// Diccionario: a thick closed book
SHAPES.lexicon = (
  <>
    <path
      {...fill}
      fillRule="evenodd"
      d="M6 2.5h14v15H6a2 2 0 0 0-2 2v-15a2 2 0 0 1 2-2zM8 6v3h8.5V6z"
    />
    <path {...st(2.4)} d="M4 19.5a2 2 0 0 0 2 2h14v-4M7.5 19.5H20" />
  </>
);
// Pleno: a full disc, a star cut out of it
SHAPES.clean = (
  <path
    {...fill}
    fillRule="evenodd"
    d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM12 5.9 13.56 9.32 17.58 9.68 14.52 12.32 15.48 16.28 12 14.18 8.52 16.28 9.48 12.32 6.42 9.68 10.44 9.32z"
  />
);
// Obra maestra: a framed picture (hills and the sun)
SHAPES.masterwork = (
  <>
    <rect {...st(2.8)} x="2.5" y="4" width="19" height="16" rx="1.6" />
    <path {...fill} d="M5.5 17.5l4.5-6 3 3.6 2.2-2.2 3.3 4.6z" />
    <circle {...fill} cx="15.8" cy="8.6" r="1.9" />
    <path {...st(2.4)} d="M9 4l3-2.5L15 4" />
  </>
);

// ── Sixth batch (LEXIO family) ──
// Chispa: a four-point spark
SHAPES.spark = (
  <>
    <path {...fill} d="M10 1.5 12.3 9 19.5 11.3 12.3 13.6 10 21 7.7 13.6.5 11.3 7.7 9z" />
    <path {...fill} d="M19 14.5l1.1 3.2 3.2 1.1-3.2 1.1L19 23.1l-1.1-3.2-3.2-1.1 3.2-1.1z" />
  </>
);
// LEXIO largo: a striped bar and an arrow past its end
SHAPES.longLexio = (
  <>
    <rect {...st(2.6)} x="1.8" y="7" width="15" height="10" rx="3" />
    <path {...st(2.4)} d="M5.5 14.5l2.5-5M10 14.5l2.5-5" />
    <path {...st(2.8)} d="M19.5 8.5 22.5 12l-3 3.5" />
  </>
);
// Enlace: two rings joined from afar
SHAPES.chainWindow = (
  <>
    <circle {...st(2.8)} cx="5" cy="12" r="3.4" />
    <circle {...st(2.8)} cx="19" cy="12" r="3.4" />
    <path {...st(2.8)} d="M8.6 12h6.8" />
  </>
);
// LEXIO dorado: a coin with an X
SHAPES.lexioGold = (
  <>
    <circle {...st(2.8)} cx="12" cy="12" r="9.2" />
    <path {...st(3)} d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8" />
  </>
);
// Precalentado: a bar already half charged
SHAPES.warmUp = (
  <>
    <rect {...st(2.6)} x="1.8" y="6.5" width="18" height="11" rx="3" />
    <rect {...fill} x="4.6" y="9.3" width="7" height="5.4" rx="1.2" />
    <path {...st(3)} d="M22.6 10.3v3.4" />
  </>
);
// Frenesí: two lightning bolts
SHAPES.frenzy = (
  <>
    <path {...fill} d="M10 1.5 2.5 12.5H7l-1.8 10 8.3-12.5H9z" />
    <path {...fill} d="M19.5 4 14 12h3.4l-1.2 8.5 6.5-10.5h-3.4z" />
  </>
);
// Crono LEXIO: a clock and an arrow going up
SHAPES.lexioClock = (
  <>
    <circle {...st(2.8)} cx="9.5" cy="13.5" r="7.8" />
    <path {...st(2.8)} d="M9.5 9.5v4.3l2.6 2" />
    <path {...st(2.8)} d="M20 10V2.5M17.3 5.2 20 2.5l2.7 2.7" />
  </>
);
// Rebobinar: two triangles going back
SHAPES.rewind = (
  <>
    <path {...fill} d="M12.4 4.2v15.6L1.6 12z" />
    <path {...fill} d="M22.6 4.2v15.6L11.8 12z" />
  </>
);
// Fiebre LEXIO: a thermometer, full
SHAPES.fever = (
  <>
    <path {...st(2.6)} d="M9.5 14.2V4.8a2.5 2.5 0 0 1 5 0v9.4" />
    <circle {...fill} cx="12" cy="17.6" r="4.6" />
    <path {...st(2.4)} d="M12 15V8.5" />
    <path {...st(2.2)} d="M18.5 6.5h3M18.5 10.5h3" />
  </>
);
// Barra pesada: a kettlebell
SHAPES.heavyBar = (
  <>
    <path {...st(2.8)} d="M8.3 9.5a3.7 3.7 0 1 1 7.4 0" />
    <path {...fill} d="M6.2 9h11.6l3.2 12.5H3z" />
  </>
);
// Corona LEXIO: a crown over an X
SHAPES.lexioCrown = (
  <>
    <path {...fill} d="M2.5 4.5l5 3.5L12 1.5l4.5 6.5 5-3.5-1.8 8H4.3z" />
    <path {...st(3.2)} d="M8 15.5l8 6M16 15.5l-8 6" />
  </>
);

/**
 * Card drawings that can also be a clan's emblem or a player's icon: every
 * shape (not the text signs), each drawing once (the heart is used by several
 * cards). Built after every drawing above, so new cards join the picker (at
 * its end: the order of the older ones does not move).
 * Retired cards (RETIRED_CARDS) keep their drawing for later, but are not
 * offered as icons.
 */
const NOT_EMBLEMS = new Set(["eliteFloor", "relicCrown", "rhymeOld", "twoForOne", ...RETIRED_CARDS]);
export const BABEL_EMBLEM_IDS: string[] = (() => {
  const seen = new Set<Shape>();
  return Object.keys(SHAPES).filter((id) => {
    // (the server takes letters only: "tileX2" goes in as "bonusTiles", same drawing)
    if (TEXT[id] || NOT_EMBLEMS.has(id) || !/^[a-zA-Z]{2,20}$/.test(id) || seen.has(SHAPES[id])) return false;
    seen.add(SHAPES[id]);
    return true;
  });
})();

/** Is there a sign for this card / item? */
export const hasGlyph = (id: string) => !!(TEXT[id] || SHAPES[id]);

export default function BabelGlyph({ id, className = "" }: { id: string; className?: string }) {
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
      <GlyphLayers shape={shape} />
    </svg>
  );
}

/**
 * A drawing in three layers: its drop and its outline (the same drawing in
 * ink, thicker; shown only when the drawing is in a colour, index.scss
 * ink-outline-svg) and the drawing itself on top. Plain geometry, no SVG
 * filter: Safari drew the filter at the drawing's 24×24 size and blew it up.
 */
export function GlyphLayers({ shape }: { shape: React.ReactNode }) {
  return (
    <>
      <g className="babel-glyph__drop" aria-hidden="true">
        {shape}
      </g>
      <g className="babel-glyph__outline" aria-hidden="true">
        {shape}
      </g>
      <g className="babel-glyph__ink">{shape}</g>
    </>
  );
}


/**
 * Card families: a tiny emblem for a card's corner (12–14 px). Not card
 * drawings (not in SHAPES, so never clan emblems or player icons; they may
 * repeat a simple shape like the heart or the star). Plain filled shapes, no
 * ink outline: at that size the outline and drop would melt them into a blob.
 */
export type BabelFamily =
  | "avaro"
  | "veloz"
  | "retador"
  | "corazones"
  | "mesura"
  | "cadena"
  | "lexico"
  | "perfeccion"
  | "lexio"
  | "lince"
  | "estratega";

export const FAMILY_SHAPES: Record<BabelFamily, React.ReactNode> = {
  // A coin: its rim and centre
  avaro: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 2.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"
    />
  ),
  // A lightning bolt
  veloz: <path {...fill} d="M14 1.5 3.5 13.5h7L8.5 22.5l12-13h-7z" />,
  // A flame
  retador: (
    <path
      {...fill}
      d="M12 1.5c1.3 4.5 7 6.5 7 13a7 7 0 0 1-14 0c0-3.4 1.7-5.7 3.5-7 0 2.4 1.2 4 2.8 4 .4-3.8-1-6.4.7-10z"
    />
  ),
  // A heart
  corazones: (
    <path {...fill} d="M12 21.5S2.5 15.5 2.5 9a4.8 4.8 0 0 1 9.5-1.7A4.8 4.8 0 0 1 21.5 9c0 6.5-9.5 12.5-9.5 12.5z" />
  ),
  // A level: two marks and the line between them
  mesura: <path {...st(3.6)} d="M3.5 5.5v13M20.5 5.5v13M3.5 12h17" />,
  // Two chain links
  cadena: (
    <>
      <rect {...st(3.2)} x="1.8" y="7" width="12.4" height="10" rx="5" />
      <rect {...st(3.2)} x="9.8" y="7" width="12.4" height="10" rx="5" />
    </>
  ),
  // LÉXICO (retired, old runs): a letter tile, its A cut out
  lexico: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M6.5 2h11A4.5 4.5 0 0 1 22 6.5v11a4.5 4.5 0 0 1-4.5 4.5h-11A4.5 4.5 0 0 1 2 17.5v-11A4.5 4.5 0 0 1 6.5 2zM10.4 5.5 5.8 18.5h3l.9-2.7h4.6l.9 2.7h3L13.6 5.5zM12 9.3l1.5 4.3h-3z"
    />
  ),
  // A star
  perfeccion: (
    <path {...fill} d="M12 1.5l3 6.6 7.2.7-5.4 4.9 1.6 7.1L12 17.1l-6.4 3.7 1.6-7.1-5.4-4.9 7.2-.7z" />
  ),
  // LEXIO's X
  lexio: <path {...st(4.2)} d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  // LINCE (the hint cards): a sharp eye, its pupil cut out
  lince: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 4.5c5.2 0 8.8 3.6 10.5 7.5-1.7 3.9-5.3 7.5-10.5 7.5S3.2 15.9 1.5 12C3.2 8.1 6.8 4.5 12 4.5zm0 3.2a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6zm0 2.3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"
    />
  ),
  // ESTRATEGA (choosing before each floor): a signpost, two ways
  estratega: <path {...fill} d="M10.75 1.5h2.5v21h-2.5zM3.5 4h13.5l3.5 3.25-3.5 3.25H3.5zM20.5 12.5H7L3.5 15.75 7 19h13.5z" />,
};

export function FamilyGlyph({ family, className = "" }: { family: BabelFamily; className?: string }) {
  return (
    <svg
      className={`babel-family-glyph ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {FAMILY_SHAPES[family]}
    </svg>
  );
}
