/**
 * Clan emblems: the eight first ones, every BABEL card drawing and some only
 * for clans, all in the same thick 24×24 style (drawn in currentColor).
 * New ids must keep to 2–20 letters (create_clan / update_clan check it).
 */
import { BABEL_EMBLEM_IDS } from "./BabelGlyph";
import { RETIRED_CARDS } from "../modes/babel/cards";

const st = (w = 3) => ({
  fill: "none",
  stroke: "currentColor",
  strokeWidth: w,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  // (the ink outline draws the same line this much thicker: index.scss)
  style: { "--sw": `${w}px` } as React.CSSProperties,
});
const fill = { fill: "currentColor" };

/** Drawings only for clans (the heart, sun, eye… come from the cards) */
export const CLAN_SHAPES: Record<string, React.ReactNode> = {
  // INFINITO CLÁSICO's empty hourglass (BABEL's "hourglass" is the filled one)
  sandglass: (
    <path
      {...st()}
      d="M5 2.8h14M5 21.2h14M7 3v2.2C7 9 12 9.6 12 12s-5 3-5 6.8V21M17 3v2.2C17 9 12 9.6 12 12s5 3 5 6.8V21"
    />
  ),
  crown: <path {...fill} d="M2.5 7.5 7.5 11.5 12 4l4.5 7.5 5-4-1.9 12.5H4.4z" />,
  star: (
    <path
      {...fill}
      d="M12 2.2l3 6.2 6.8.9-5 4.7 1.3 6.8L12 17.5l-6.1 3.3 1.3-6.8-5-4.7 6.8-.9z"
    />
  ),
  flame: (
    <path
      {...fill}
      d="M12 1.8c1.2 4.4 6.5 6.4 6.5 12.6a6.5 6.5 0 0 1-13 0c0-3.2 1.6-5.4 3.3-6.6 0 2.3 1.1 3.8 2.6 3.8.4-3.6-1-6.1.6-9.8z"
    />
  ),
  moon: <path {...fill} d="M20.5 14.6A8.8 8.8 0 1 1 9.4 3.5a7.2 7.2 0 0 0 11.1 11.1z" />,
  drop: <path {...fill} d="M12 2.2s7.2 7.6 7.2 12.6a7.2 7.2 0 0 1-14.4 0C4.8 9.8 12 2.2 12 2.2z" />,
  leaf: (
    <path
      {...fill}
      d="M20.5 3.5C9.5 3.5 3.5 8.6 3.5 15.8c0 1.6.3 3.1.9 4.7 1.2-4.3 4.2-7.6 9.1-9.7-4 3.1-6.3 6.2-7.2 9.7 9.3-.2 14.2-6.2 14.2-17z"
    />
  ),
  mountain: <path {...fill} d="M1.5 20.5 9 6.5l4.3 7.6 2.6-4.1 6.6 10.5z" />,
  anchor: (
    <>
      <circle {...st(3)} cx="12" cy="4.8" r="2.3" />
      <path {...st(3)} d="M12 7.5v13.5M4.5 13a7.5 7.5 0 0 0 15 0M8.5 10.5h7" />
    </>
  ),
  rocket: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M12 1.5c3.6 2.6 5.2 6.6 5.2 10.8l2.6 3.3v5l-4.4-2.2H8.6l-4.4 2.2v-5l2.6-3.3C6.8 8.1 8.4 4.1 12 1.5zm0 6.7a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2z"
    />
  ),
  paw: (
    <>
      <ellipse {...fill} cx="12" cy="16.3" rx="5" ry="4.4" />
      <circle {...fill} cx="4.8" cy="10.6" r="2.3" />
      <circle {...fill} cx="9.2" cy="5.8" r="2.4" />
      <circle {...fill} cx="14.8" cy="5.8" r="2.4" />
      <circle {...fill} cx="19.2" cy="10.6" r="2.3" />
    </>
  ),
  ghost: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M4.5 21.5V10.5a7.5 7.5 0 0 1 15 0v11l-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2zM9.3 8.6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm5.4 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"
    />
  ),
  gem: <path {...fill} d="M6.8 3h10.4l4.8 6.2L12 21.5 2 9.2z" />,
  tower: (
    <path
      {...fill}
      fillRule="evenodd"
      d="M4.5 21.5V10.5h2V3.5h3v2.5h1.5V3.5h2V6h1.5V3.5h3v7h2v11zm6-5a1.5 1.5 0 0 1 3 0v5h-3z"
    />
  ),
  trophy: (
    <>
      <path {...fill} d="M6.5 2.5h11V8a5.5 5.5 0 0 1-11 0zM10.8 13.2h2.4v4.6h-2.4zM8 18.3h8v3.2H8z" />
      <path
        {...st(2.8)}
        d="M6.8 4.8H3.8v1.5a3.8 3.8 0 0 0 3.8 3.8M17.2 4.8h3v1.5a3.8 3.8 0 0 1-3.8 3.8"
      />
    </>
  ),
  note: (
    <path
      {...fill}
      d="M9.5 17.6a3.3 3.3 0 1 1-2.2-3.1V4.2l13-2.5v13.8a3.3 3.3 0 1 1-2.2-3.1V6.7l-8.6 1.7z"
    />
  ),  // Girasol: its head of petals on a stem with a leaf
  sunflower: (
    <>
    <ellipse {...fill} cx="12.00" cy="3.60" rx="1.55" ry="2.5" transform="rotate(0 12.00 3.60)" />
    <ellipse {...fill} cx="14.94" cy="4.55" rx="1.55" ry="2.5" transform="rotate(36 14.94 4.55)" />
    <ellipse {...fill} cx="16.76" cy="7.05" rx="1.55" ry="2.5" transform="rotate(72 16.76 7.05)" />
    <ellipse {...fill} cx="16.76" cy="10.15" rx="1.55" ry="2.5" transform="rotate(108 16.76 10.15)" />
    <ellipse {...fill} cx="14.94" cy="12.65" rx="1.55" ry="2.5" transform="rotate(144 14.94 12.65)" />
    <ellipse {...fill} cx="12.00" cy="13.60" rx="1.55" ry="2.5" transform="rotate(180 12.00 13.60)" />
    <ellipse {...fill} cx="9.06" cy="12.65" rx="1.55" ry="2.5" transform="rotate(216 9.06 12.65)" />
    <ellipse {...fill} cx="7.24" cy="10.15" rx="1.55" ry="2.5" transform="rotate(252 7.24 10.15)" />
    <ellipse {...fill} cx="7.24" cy="7.05" rx="1.55" ry="2.5" transform="rotate(288 7.24 7.05)" />
    <ellipse {...fill} cx="9.06" cy="4.55" rx="1.55" ry="2.5" transform="rotate(324 9.06 4.55)" />
    <circle {...fill} cx="12" cy="8.6" r="2.1" />
    <path {...st(2.8)} d="M12 15.6v6.9" />
    <path {...fill} d="M12.6 20.4c.3-2.4 2.3-3.9 5.4-3.6-.4 2.6-2.5 3.9-5.4 3.6z" />
  </>
  ),
  // FIESTA's party popper (the mode's icon): four rays out of its mouth
  popper: (
    <>
      <path {...st(2.8)} fill="currentColor" d="M2.6 21.4 6.4 11.4l6.2 6.2z" />
      <path {...st(3)} d="M16.4 14.8l4 .3M15.5 10.9l3.5-2M12.6 8.2l1.7-3.6M8.7 7.7l-.7-3.9" />
    </>
  ),
};

/** The first eight (clans made before keep theirs; "shield" is the default) */
const FIRST = ["shield", "umbrella", "lantern", "hawkEye", "streak", "amulet", "hourglass", "magnet"];

/** Every emblem in picker order: the first eight, the clan-only ones, the rest
 *  of the BABEL card drawings */
export const CLAN_EMBLEMS: string[] = [
  // (retired BABEL cards: their drawings are kept, not offered)
  ...FIRST.filter((id) => !RETIRED_CARDS.includes(id)),
  ...Object.keys(CLAN_SHAPES),
  ...BABEL_EMBLEM_IDS.filter((id) => !FIRST.includes(id)),
];
